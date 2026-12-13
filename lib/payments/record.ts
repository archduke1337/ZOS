import "server-only"

import { ID, Query } from "node-appwrite"
import { createAdminClient } from "@/lib/appwrite/server"
import { appwriteConfig } from "@/lib/appwrite/config"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { listAllDocuments } from "@/lib/appwrite/list"
import { TxAbort, withTransaction } from "@/lib/appwrite/transaction"
import { creditsTotalCents, remainingCents, statusAfterPaymentChange } from "@/lib/finance/invoice-state"
import { formatCurrency } from "@/lib/finance/money"
import { utcTodayKey } from "@/lib/dates"
import { isNotFoundError } from "@/lib/errors"
import { mapGatewayMethod, type ParsedGatewayPayment } from "./webhook"
import { sendEmail } from "@/lib/email/send"
import { buildPaymentReceiptEmail } from "@/lib/email/invoice-mail"
import { escapeHtml } from "@/lib/email/templates"
import { relationId } from "@/lib/appwrite/activity-project"
import type { CreditNote, Invoice, InvoicePayment, PaymentLink } from "@/lib/appwrite/types"

const C = appwriteConfig.collections

export type RecordGatewayResult =
  | { recorded: true; status: string }
  | { recorded: false; reason: "duplicate" | "already_paid" | "cancelled" | "draft" | "invoice_not_found" }

/**
 * Read the invoice snapshot, then stage a write so competing transactions
 * conflict. The staged write must CHANGE a value: verified live against
 * TablesDB (scripts/verify-transactions.ts) that rewriting the same status
 * does not conflict — two concurrent ₹100 payments against a ₹100 invoice
 * both committed — while incrementing the `version` counter does conflict
 * and serialises writers. Shared by staff payments, invoice edits,
 * recalculation and the gateway.
 */
export async function stageInvoiceForPayment(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"], invoiceId: string, transactionId: string): Promise<Invoice> {
  const databaseId = await workspaceDatabaseId()
  const invoice = await databases.getRow({ databaseId, tableId: C.invoices, rowId: invoiceId, transactionId })
  const status = typeof invoice.status === "string" ? invoice.status : "draft"
  const currentVersion = typeof invoice.version === "number" ? invoice.version : 0
  await databases.updateRow({
    databaseId, tableId: C.invoices, rowId: invoiceId,
    data: { status, version: currentVersion + 1 },
    permissions: undefined, transactionId,
  })
  return invoice as unknown as Invoice
}

/** Sum of credit-note amounts (cents) for an invoice; credits settle like payments. */
export async function creditCentsForInvoice(
  databases: Awaited<ReturnType<typeof createAdminClient>>["databases"],
  invoiceId: string,
  transactionId?: string,
): Promise<number> {
  const credits = await listAllDocuments<CreditNote>(
    databases, C.creditNotes, [Query.equal("invoiceId", invoiceId), Query.orderAsc("$id")], transactionId,
  )
  return creditsTotalCents(credits)
}

export interface ActivePaymentLink { url: string; expiresAt: string | null; amount: number }

/**
 * The live agency-issued link per invoice: newest active, unexpired row
 * carrying a provider URL. Payment initiation is agency-controlled, so
 * the portal only ever surfaces links minted by staff — it never creates one.
 */
export async function batchActivePaymentLinks(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"], invoiceIds: string[]): Promise<Map<string, ActivePaymentLink>> {
  const byInvoice = new Map<string, ActivePaymentLink>()
  if (invoiceIds.length === 0) return byInvoice
  const links = await listAllDocuments<PaymentLink>(databases, C.paymentLinks, [
    Query.equal("invoiceId", invoiceIds), Query.equal("status", "active"),
    Query.orderDesc("$createdAt"), Query.orderDesc("$id"),
  ])
  const now = Date.now()
  for (const link of links) {
    if (!link.url || byInvoice.has(link.invoiceId)) continue
    if (link.expiresAt && new Date(link.expiresAt).getTime() <= now) continue
    byInvoice.set(link.invoiceId, { url: link.url, expiresAt: link.expiresAt, amount: link.amount })
  }
  return byInvoice
}

/** Re-derive and persist the invoice status from its recorded payments. Returns the new status. */
export async function syncInvoicePaymentStatus(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"], invoice: Invoice, transactionId: string): Promise<string> {
  const payments = await listAllDocuments<InvoicePayment>(
    databases, C.invoicePayments, [Query.equal("invoice", invoice.$id), Query.orderAsc("$id")], transactionId,
  )
  const creditsCents = await creditCentsForInvoice(databases, invoice.$id, transactionId)
  const status = statusAfterPaymentChange(invoice, payments, utcTodayKey(), creditsCents)
  if (status !== invoice.status) {
    await databases.updateRow({ databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: invoice.$id, data: { status }, permissions: undefined, transactionId })
  }
  return status
}

type GatewayEventInput = {
  eventType: string
  reason: string
  invoiceId?: string | null
  providerPaymentId?: string | null
  amountCents?: number | null
}

/**
 * Dead-letter write for gateway money that could not be booked. Best-effort:
 * a failed event write must never mask the webhook outcome, but the row is
 * what makes "client paid, invoice cancelled" reconcilable from the app
 * instead of from server logs.
 */
async function writeGatewayEvent(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"], input: GatewayEventInput): Promise<void> {
  try {
    await databases.createRow({
      databaseId: await workspaceDatabaseId(), tableId: C.gatewayEvents, rowId: ID.unique(),
      data: {
        eventType: input.eventType.slice(0, 100),
        invoiceId: input.invoiceId || null,
        providerPaymentId: input.providerPaymentId || null,
        amountCents: input.amountCents ?? null,
        reason: input.reason.slice(0, 200),
      },
    })
  } catch (error) {
    console.error("[payments] gateway event write failed", { reason: input.reason, error: error instanceof Error ? error.message : "unknown" })
  }
}

/**
 * Record a verified gateway event we do not book automatically (partial
 * payments, refunds, disputes). Extracts the invoice binding loosely from
 * the signed payload; the row is for human reconciliation.
 */
export async function recordUnhandledGatewayEvent(eventType: string, payload: unknown): Promise<void> {
  const recordOf = (value: unknown) => typeof value === "object" && value !== null ? value as Record<string, unknown> : null
  const root = recordOf(payload)
  const body = recordOf(root?.payload) ?? {}
  const payment = recordOf(recordOf(body.payment)?.entity)
  const link = recordOf(recordOf(body.payment_link)?.entity)
  const notes = recordOf(link?.notes) ?? {}
  const invoiceId = typeof notes.invoice_id === "string" && notes.invoice_id
    ? notes.invoice_id
    : typeof link?.reference_id === "string" && link.reference_id.startsWith("zus-")
      ? link.reference_id.slice(4).split("-")[0]
      : null
  const amount = typeof payment?.amount === "number" ? payment.amount : typeof link?.amount_paid === "number" ? link.amount_paid : null
  const { databases } = await createAdminClient()
  await writeGatewayEvent(databases, {
    eventType,
    reason: "unhandled_event",
    invoiceId,
    providerPaymentId: typeof payment?.id === "string" ? payment.id : null,
    amountCents: amount,
  })
}

/**
 * Payer notifications (link delivery + reminders) go to the client; the
 * agency learns about money through this alert instead. Best-effort and
 * env-gated (`ZOS_PAYMENT_ALERT_EMAIL`): a mail failure must never fail the
 * webhook after the payment is already booked.
 */
async function notifyAgencyOfGatewayPayment(
  databases: Awaited<ReturnType<typeof createAdminClient>>["databases"],
  parsed: ParsedGatewayPayment,
  status: string,
): Promise<void> {
  const alertEmail = process.env.ZOS_PAYMENT_ALERT_EMAIL?.trim()
  if (!alertEmail) return
  try {
    const invoice = await databases.getRow({
      databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: parsed.invoiceId,
    }).catch(() => null)
    const invoiceNumber = typeof invoice?.invoiceNumber === "string" ? invoice.invoiceNumber : parsed.invoiceId
    const clientId = invoice ? relationId((invoice as unknown as Invoice).client) : null
    const clientRow = clientId
      ? await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId }).catch(() => null)
      : null
    const clientName = typeof clientRow?.name === "string" ? clientRow.name : "A client"
    const amount = formatCurrency(parsed.amountPaise / 100)
    const subject = `Payment received — ${invoiceNumber} (${amount})`
    await sendEmail({
      to: alertEmail,
      subject,
      replyTo: alertEmail,
      html: `<p><strong>${escapeHtml(clientName)}</strong> paid <strong>${escapeHtml(amount)}</strong> against invoice <strong>${escapeHtml(invoiceNumber)}</strong>.</p><p>Invoice status is now: ${escapeHtml(status)}. Razorpay payment ${escapeHtml(parsed.providerPaymentId)} via ${escapeHtml(mapGatewayMethod(parsed.method))}.</p>`,
      text: `${clientName} paid ${amount} against invoice ${invoiceNumber}. Status: ${status}. Razorpay payment ${parsed.providerPaymentId}.`,
    })
  } catch (error) {
    console.error("[payments] agency payment alert failed", { error: error instanceof Error ? error.message : "unknown" })
  }
}

/**
 * Automatic payment receipt to the client for a booked gateway payment.
 * Shows the booked amount (looked up by the Razorpay reference), not the
 * gross collected amount, so a capped booking never overstates the receipt.
 * Best-effort: the payment is already booked when this runs.
 */
async function notifyClientOfGatewayPayment(
  databases: Awaited<ReturnType<typeof createAdminClient>>["databases"],
  parsed: ParsedGatewayPayment,
  status: string,
): Promise<void> {
  try {
    const reference = `razorpay:${parsed.providerPaymentId}`
    const payments = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", parsed.invoiceId), Query.orderAsc("$id"),
    ])
    const payment = payments.find(row => row.gatewayReference === reference || row.reference === reference)
    if (!payment) return
    const invoice = await databases.getRow({
      databaseId: await workspaceDatabaseId(), tableId: C.invoices, rowId: parsed.invoiceId,
    }).catch(() => null) as unknown as Invoice | null
    if (!invoice) return
    const clientId = relationId(invoice.client)
    const clientRow = clientId
      ? await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.clients, rowId: clientId }).catch(() => null)
      : null
    const clientEmail = typeof clientRow?.email === "string" && clientRow.email.trim() ? clientRow.email.trim() : null
    if (!clientEmail) return
    const clientName = typeof clientRow?.name === "string" && clientRow.name ? clientRow.name : "there"
    const tdsAmount = typeof payment.tdsAmount === "number" && payment.tdsAmount > 0 ? payment.tdsAmount : null
    const creditsCents = await creditCentsForInvoice(databases, parsed.invoiceId)
    const balanceAfter = Math.max(0, remainingCents(Number(invoice.total), payments) - creditsCents) / 100
    const email = buildPaymentReceiptEmail({
      invoiceNumber: typeof invoice.invoiceNumber === "string" && invoice.invoiceNumber ? invoice.invoiceNumber : parsed.invoiceId,
      clientName,
      amount: Number(payment.amount),
      tdsAmount,
      paymentDate: payment.paymentDate || parsed.paidAt,
      paymentMethod: payment.paymentMethod || mapGatewayMethod(parsed.method),
      reference,
      balanceAfter,
      statusLabel: status,
    })
    const sent = await sendEmail({ to: clientEmail, subject: email.subject, html: email.html, text: email.text })
    if (!sent.sent) {
      console.error("[payments] client gateway receipt email not sent", { invoiceId: parsed.invoiceId, reason: sent.reason })
    }
  } catch (error) {
    console.error("[payments] client gateway receipt email failed", { invoiceId: parsed.invoiceId, error: error instanceof Error ? error.message : "unknown" })
  }
}

/**
 * Record a verified gateway payment against its invoice, using the same
 * transactional staging as the staff recordPayment action. Idempotent by
 * provider payment id (stored in the payment `reference`): Razorpay retries
 * webhooks, so a redelivery must never double-record.
 */
export async function recordGatewayPayment(parsed: ParsedGatewayPayment): Promise<RecordGatewayResult> {
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const reference = `razorpay:${parsed.providerPaymentId}`

  try {
    const result = await withTransaction(databases, async transactionId => {
      let invoice: Invoice
      try {
        invoice = await stageInvoiceForPayment(databases, parsed.invoiceId, transactionId)
      } catch (error) {
        if (isNotFoundError(error)) throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "invoice_not_found" })
        throw error
      }

      if (invoice.status === "cancelled") throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "cancelled" })
      if (invoice.status === "draft") throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "draft" })

      const existing = await listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
        Query.equal("invoice", invoice.$id), Query.orderAsc("$id"),
      ], transactionId)
      if (existing.some(payment => payment.reference === reference || payment.gatewayReference === reference)) {
        throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "duplicate" })
      }

      const creditsCents = await creditCentsForInvoice(databases, invoice.$id, transactionId)
      const remaining = remainingCents(invoice.total, existing) - creditsCents
      if (remaining <= 0) throw new TxAbort<RecordGatewayResult>({ recorded: false, reason: "already_paid" })

      // The gateway collected the full link amount; if staff also recorded
      // part of it manually in the meantime, only the remainder is booked so
      // the ledger never exceeds the invoice total.
      const amountCents = Math.min(parsed.amountPaise, remaining)
      const capped = amountCents < parsed.amountPaise
      await databases.createRow({
        databaseId, tableId: C.invoicePayments, rowId: ID.unique(),
        data: {
          invoice: invoice.$id,
          amount: amountCents / 100,
          paymentDate: parsed.paidAt,
          paymentMethod: mapGatewayMethod(parsed.method),
          reference,
          gatewayReference: reference,
          notes: capped ? "Razorpay payment (partially recorded earlier)" : "Razorpay payment link",
        },
        permissions: undefined, transactionId,
      })

      // Money Razorpay collected beyond the remaining balance is real cash
      // with no ledger home; dead-letter it instead of silently truncating.
      if (capped) {
        await databases.createRow({
          databaseId, tableId: C.gatewayEvents, rowId: ID.unique(),
          data: {
            eventType: "payment_link.paid",
            invoiceId: invoice.$id,
            providerPaymentId: parsed.providerPaymentId,
            amountCents: parsed.amountPaise - amountCents,
            reason: "excess_unrecorded",
          },
          permissions: undefined, transactionId,
        })
      }

      if (parsed.providerLinkId) {
        const links = await listAllDocuments<{ $id: string }>(databases, C.paymentLinks, [
          Query.equal("referenceId", parsed.providerLinkId),
        ], transactionId)
        for (const link of links) {
          await databases.updateRow({ databaseId, tableId: C.paymentLinks, rowId: link.$id, data: { status: "paid" }, permissions: undefined, transactionId })
        }
      }

      const status = await syncInvoicePaymentStatus(databases, invoice, transactionId)

      return { recorded: true, status } satisfies RecordGatewayResult
    })
    if (result.recorded) {
      await notifyAgencyOfGatewayPayment(databases, parsed, result.status)
      await notifyClientOfGatewayPayment(databases, parsed, result.status)
    }
    return result
  } catch (error) {
    if (error instanceof TxAbort) {
      const result = error.reason as RecordGatewayResult
      // Paid-but-unrecorded events must survive as rows, not log lines. A
      // duplicate needs no row: the original booking already exists.
      if (!result.recorded && result.reason !== "duplicate") {
        await writeGatewayEvent(databases, {
          eventType: "payment_link.paid",
          reason: result.reason,
          invoiceId: parsed.invoiceId,
          providerPaymentId: parsed.providerPaymentId,
          amountCents: parsed.amountPaise,
        })
      }
      return result
    }
    throw error
  }
}
