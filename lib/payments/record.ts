import "server-only"

import { ID, Query } from "node-appwrite"
import { createAdminClient } from "@/lib/appwrite/server"
import { appwriteConfig } from "@/lib/appwrite/config"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { listAllDocuments } from "@/lib/appwrite/list"
import { TxAbort, withTransaction } from "@/lib/appwrite/transaction"
import { remainingCents, statusAfterPaymentChange } from "@/lib/finance/invoice-state"
import { utcTodayKey } from "@/lib/dates"
import { isNotFoundError } from "@/lib/errors"
import { mapGatewayMethod, type ParsedGatewayPayment } from "./webhook"
import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"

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

/** Re-derive and persist the invoice status from its recorded payments. Returns the new status. */
export async function syncInvoicePaymentStatus(databases: Awaited<ReturnType<typeof createAdminClient>>["databases"], invoice: Invoice, transactionId: string): Promise<string> {
  const payments = await listAllDocuments<InvoicePayment>(
    databases, C.invoicePayments, [Query.equal("invoice", invoice.$id), Query.orderAsc("$id")], transactionId,
  )
  const status = statusAfterPaymentChange(invoice, payments, utcTodayKey())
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
    return await withTransaction(databases, async transactionId => {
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

      const remaining = remainingCents(invoice.total, existing)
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
