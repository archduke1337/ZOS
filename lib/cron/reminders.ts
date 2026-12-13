import "server-only"

import { ID, Query } from "node-appwrite"
import { createAdminClient } from "@/lib/appwrite/server"
import { appwriteConfig } from "@/lib/appwrite/config"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { listAllDocuments } from "@/lib/appwrite/list"
import { withTransaction, type DatabasesClient } from "@/lib/appwrite/transaction"
import { remainingCents, settledCents, toCents } from "@/lib/finance/invoice-state"
import { randomAlphanumericSuffix } from "@/lib/finance/documents"
import { batchActivePaymentLinks } from "@/lib/payments/record"
import { utcTodayKey } from "@/lib/dates"
import { sendEmail } from "@/lib/email/send"
import { buildDailyDigestEmail, buildInvoiceReminderEmail } from "@/lib/email/invoice-mail"
import { relationId } from "@/lib/appwrite/activity-project"
import { advanceNextDate, daysOverdueFor } from "./date-helpers"
import type { Client, CreditNote, Invoice, InvoicePayment, RecurringExpense, RecurringInvoice } from "@/lib/appwrite/types"

/**
 * Daily cron work: invoice payment reminders, the agency digest, and
 * materialising due recurring schedules. There is no user session here, so
 * this uses the admin client directly and bypasses the staff action guards;
 * the `CRON_SECRET` Bearer check in app/api/cron/reminders/route.ts is the
 * authentication boundary for everything below.
 */

const C = appwriteConfig.collections

const OPEN_INVOICE_STATUSES = ["sent", "partially_paid", "overdue"]
const REMINDER_DAYS_OVERDUE = new Set([1, 3, 7, 14, 30])
const EXPENSE_CATEGORIES = new Set(["travel", "software", "hardware", "contractor", "marketing", "office", "other"])
const DAY_MS = 86_400_000

export interface CronSummary {
  remindersSent: number
  digestSent: boolean
  invoicesCreated: number
  expensesCreated: number
}

function isDue(nextDate: string | null | undefined, nowMs: number): boolean {
  if (!nextDate) return false
  const time = new Date(nextDate).getTime()
  return Number.isFinite(time) && time <= nowMs
}

export interface OpenInvoicesLoaded {
  invoices: Invoice[]
  payments: InvoicePayment[]
  paymentsByInvoiceId: Map<string, InvoicePayment[]>
  creditsByInvoiceId: Map<string, number>
  paymentLinksByInvoiceId: Map<string, { url: string; amount: number }>
}

async function loadOpenInvoicesAndPayments(databases: DatabasesClient): Promise<OpenInvoicesLoaded> {
  // Earliest due first so a capped run always reaches the oldest debts.
  const invoices = await listAllDocuments<Invoice>(databases, C.invoices, [
    Query.equal("status", OPEN_INVOICE_STATUSES), Query.orderAsc("dueDate"), Query.orderAsc("$id"),
  ])
  const invoiceIds = invoices.map(invoice => invoice.$id)
  const [payments, credits] = invoiceIds.length === 0 ? [[], []] : await Promise.all([
    listAllDocuments<InvoicePayment>(databases, C.invoicePayments, [
      Query.equal("invoice", invoiceIds), Query.orderAsc("$id"),
    ]),
    listAllDocuments<CreditNote>(databases, C.creditNotes, [
      Query.equal("invoiceId", invoiceIds), Query.orderAsc("$id"),
    ]),
  ])
  const paymentsByInvoiceId = new Map<string, InvoicePayment[]>()
  for (const payment of payments) {
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) continue
    const existing = paymentsByInvoiceId.get(invoiceId) ?? []
    existing.push(payment)
    paymentsByInvoiceId.set(invoiceId, existing)
  }
  const creditsByInvoiceId = new Map<string, number>()
  for (const credit of credits) {
    const amount = Number(credit.amount ?? 0)
    if (!credit.invoiceId || !Number.isFinite(amount)) continue
    creditsByInvoiceId.set(credit.invoiceId, (creditsByInvoiceId.get(credit.invoiceId) ?? 0) + toCents(amount))
  }
  const paymentLinks = await batchActivePaymentLinks(databases, invoiceIds)
  const paymentLinksByInvoiceId = new Map<string, { url: string; amount: number }>()
  for (const [id, link] of paymentLinks) paymentLinksByInvoiceId.set(id, { url: link.url, amount: link.amount })
  return { invoices, payments, paymentsByInvoiceId, creditsByInvoiceId, paymentLinksByInvoiceId }
}

const REMINDER_EMAIL_CAP = 100

export async function runInvoiceReminders(databases: DatabasesClient, preloaded?: OpenInvoicesLoaded): Promise<number> {
  const todayKey = utcTodayKey()
  const { invoices, paymentsByInvoiceId, creditsByInvoiceId, paymentLinksByInvoiceId } = preloaded ?? await loadOpenInvoicesAndPayments(databases)
  if (invoices.length === 0) return 0

  const clients = await listAllDocuments<Client>(databases, C.clients, [Query.orderAsc("$id")])
  const clientsById = new Map(clients.map(client => [client.$id, client]))

  let sent = 0
  for (const invoice of invoices) {
    if (sent >= REMINDER_EMAIL_CAP) {
      console.error("[cron] reminder cap reached; remaining invoices wait for the next run", { cap: REMINDER_EMAIL_CAP })
      break
    }
    try {
      const daysOverdue = daysOverdueFor(invoice.dueDate, todayKey)
      if (daysOverdue === null || !(daysOverdue === 0 || REMINDER_DAYS_OVERDUE.has(daysOverdue))) continue

      const payments = paymentsByInvoiceId.get(invoice.$id) ?? []
      const creditsCents = creditsByInvoiceId.get(invoice.$id) ?? 0
      const remaining = remainingCents(Number(invoice.total ?? 0), payments) - creditsCents
      if (remaining <= 0) continue

      const clientId = relationId(invoice.client)
      const client = clientId ? clientsById.get(clientId) : undefined
      const clientEmail = client?.email?.trim()
      if (!clientEmail) continue

      const link = paymentLinksByInvoiceId.get(invoice.$id)
      const email = buildInvoiceReminderEmail({
        invoiceNumber: invoice.invoiceNumber,
        clientName: client?.name?.trim() || "there",
        amountDue: remaining / 100,
        total: Number(invoice.total ?? 0),
        paid: (settledCents(payments) + creditsCents) / 100,
        dueDate: invoice.dueDate,
        daysOverdue,
        // Only attach the link while its amount still equals the live
        // balance — a stale-amount link must never be emailed.
        paymentLinkUrl: link && toCents(link.amount) === remaining ? link.url : null,
      })
      const result = await sendEmail({ to: clientEmail, subject: email.subject, html: email.html, text: email.text })
      if (result.sent) {
        sent++
      } else {
        console.error("[cron] invoice reminder email not sent", { invoiceId: invoice.$id, reason: result.reason })
      }
    } catch (error) {
      console.error("[cron] invoice reminder failed", { invoiceId: invoice.$id, error: error instanceof Error ? error.message : "unknown" })
    }
  }
  return sent
}

export async function runDailyDigest(databases: DatabasesClient, preloaded?: OpenInvoicesLoaded): Promise<boolean> {
  const to = process.env.ZOS_PAYMENT_ALERT_EMAIL?.trim()
  if (!to) return false

  const todayKey = utcTodayKey()
  const { invoices, payments, paymentsByInvoiceId, creditsByInvoiceId } = preloaded ?? await loadOpenInvoicesAndPayments(databases)

  const collectedTodayPayments = payments.filter(payment => payment.paymentDate?.slice(0, 10) === todayKey)
  const collectedTodayCents = collectedTodayPayments.reduce((sum, payment) => sum + toCents(Number(payment.amount ?? 0)), 0)

  let overdueCount = 0
  let overdueCents = 0
  let dueTodayCount = 0
  let dueTodayCents = 0
  for (const invoice of invoices) {
    const dueKey = invoice.dueDate?.slice(0, 10)
    if (!dueKey) continue
    const remaining = remainingCents(Number(invoice.total ?? 0), paymentsByInvoiceId.get(invoice.$id) ?? []) - (creditsByInvoiceId.get(invoice.$id) ?? 0)
    if (remaining <= 0) continue
    if (dueKey < todayKey) {
      overdueCount++
      overdueCents += remaining
    } else if (dueKey === todayKey) {
      dueTodayCount++
      dueTodayCents += remaining
    }
  }

  if (collectedTodayCents === 0 && overdueCount === 0 && dueTodayCount === 0) return false

  const email = buildDailyDigestEmail({
    date: todayKey,
    collectedToday: collectedTodayCents / 100,
    collectedCount: collectedTodayPayments.length,
    overdueCount,
    overdueAmount: overdueCents / 100,
    dueTodayCount,
    dueTodayAmount: dueTodayCents / 100,
  })
  const result = await sendEmail({ to, subject: email.subject, html: email.html, text: email.text })
  if (!result.sent) {
    console.error("[cron] daily digest email not sent", { reason: result.reason })
  }
  return result.sent
}

async function uniqueCronInvoiceNumber(databases: DatabasesClient, databaseId: string): Promise<string> {
  const now = new Date()
  const base = `INV-${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, "0")}`
  let candidate = `${base}-${randomAlphanumericSuffix(4)}`
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await databases.listRows({
      databaseId, tableId: C.invoices, queries: [Query.equal("invoiceNumber", candidate), Query.limit(1)],
    })
    if (existing.rows.length === 0) return candidate
    candidate = `${base}-${randomAlphanumericSuffix(4)}`
  }
  throw new Error("Could not generate a unique invoice number for a recurring invoice.")
}

export async function runRecurringInvoices(databases: DatabasesClient): Promise<number> {
  const databaseId = await workspaceDatabaseId()
  const rows = await listAllDocuments<RecurringInvoice>(databases, C.recurringInvoices, [
    Query.equal("active", true), Query.orderAsc("nextDate"), Query.orderAsc("$id"),
  ])
  const now = new Date()
  const nowMs = now.getTime()

  let created = 0
  for (const row of rows) {
    if (!isDue(row.nextDate, nowMs)) continue
    try {
      const amount = Number(row.amount)
      const clientExists = row.clientId
        ? await databases.getRow({ databaseId, tableId: C.clients, rowId: row.clientId }).then(() => true).catch(() => false)
        : false
      if (!clientExists || !Number.isFinite(amount) || amount <= 0) {
        // Poison row (deleted client / invalid amount): quarantine so it
        // stops retrying daily instead of failing forever.
        console.error("[cron] recurring invoice schedule quarantined (missing client or invalid amount)", { recurringInvoiceId: row.$id })
        await databases.updateRow({
          databaseId, tableId: C.recurringInvoices, rowId: row.$id, data: { active: false },
        }).catch(() => undefined)
        continue
      }
      const invoiceNumber = await uniqueCronInvoiceNumber(databases, databaseId)
      // Draft only: staff review and Send from the invoices page issues the
      // payment link; the cron never contacts the client money-side.
      // Invoice + item + schedule advance commit atomically: a failure
      // anywhere creates nothing and retries cleanly tomorrow.
      await withTransaction(databases, async transactionId => {
        const invoice = await databases.createRow({
          databaseId, tableId: C.invoices, rowId: ID.unique(), transactionId, data: {
            client: row.clientId,
            projectId: row.projectId || null,
            invoiceNumber,
            status: "draft",
            subtotal: amount,
            taxRate: 0,
            taxAmount: 0,
            discount: 0,
            total: amount,
            issueDate: now.toISOString(),
            dueDate: new Date(nowMs + 14 * DAY_MS).toISOString(),
            notes: row.description || null,
            createdBy: "system-cron",
            version: 0,
          },
        })
        await databases.createRow({
          databaseId, tableId: C.invoiceItems, rowId: ID.unique(), transactionId, data: {
            invoice: invoice.$id,
            description: row.description || "Recurring service",
            quantity: 1,
            unitPrice: amount,
            amount,
            sortOrder: 0,
          },
        })
        await databases.updateRow({
          databaseId, tableId: C.recurringInvoices, rowId: row.$id, transactionId,
          data: { nextDate: advanceNextDate(row.nextDate, Number(row.intervalMonths)) },
        })
      })
      created++
    } catch (error) {
      console.error("[cron] recurring invoice failed", { recurringInvoiceId: row.$id, error: error instanceof Error ? error.message : "unknown" })
    }
  }
  return created
}

export async function runRecurringExpenses(databases: DatabasesClient): Promise<number> {
  const databaseId = await workspaceDatabaseId()
  const rows = await listAllDocuments<RecurringExpense>(databases, C.recurringExpenses, [
    Query.equal("active", true), Query.orderAsc("nextDate"), Query.orderAsc("$id"),
  ])
  const now = new Date()
  const nowMs = now.getTime()

  let created = 0
  for (const row of rows) {
    if (!isDue(row.nextDate, nowMs)) continue
    try {
      const amount = Number(row.amount)
      const projectExists = row.projectId
        ? await databases.getRow({ databaseId, tableId: C.projects, rowId: row.projectId }).then(() => true).catch(() => false)
        : false
      if (!projectExists || !Number.isFinite(amount) || amount <= 0) {
        console.error("[cron] recurring expense schedule quarantined (missing project or invalid amount)", { recurringExpenseId: row.$id })
        await databases.updateRow({
          databaseId, tableId: C.recurringExpenses, rowId: row.$id, data: { active: false },
        }).catch(() => undefined)
        continue
      }
      // `expenses.category` is an enum while the schedule stores free text:
      // keep known categories, fold anything else into "other" (logged).
      const normalizedCategory = String(row.category ?? "").trim().toLowerCase()
      const category = EXPENSE_CATEGORIES.has(normalizedCategory) ? normalizedCategory : "other"
      if (category === "other" && normalizedCategory && normalizedCategory !== "other") {
        console.error("[cron] recurring expense category folded to other", { recurringExpenseId: row.$id, category: row.category })
      }
      await withTransaction(databases, async transactionId => {
        await databases.createRow({
          databaseId, tableId: C.expenses, rowId: ID.unique(), transactionId, data: {
            projectId: row.projectId,
            category,
            amount,
            description: row.description || null,
            expenseDate: now.toISOString(),
            addedBy: "system-cron",
          },
        })
        await databases.updateRow({
          databaseId, tableId: C.recurringExpenses, rowId: row.$id, transactionId,
          data: { nextDate: advanceNextDate(row.nextDate, Number(row.intervalMonths)) },
        })
      })
      created++
    } catch (error) {
      console.error("[cron] recurring expense failed", { recurringExpenseId: row.$id, error: error instanceof Error ? error.message : "unknown" })
    }
  }
  return created
}

export async function runRemindersCron(): Promise<CronSummary> {
  const summary: CronSummary = { remindersSent: 0, digestSent: false, invoicesCreated: 0, expensesCreated: 0 }
  const { databases } = await createAdminClient()

  // Money creation first: recurring drafts must not wait behind courtesy
  // reminder mail if the platform time budget runs out mid-run.
  try {
    summary.invoicesCreated = await runRecurringInvoices(databases)
  } catch (error) {
    console.error("[cron] recurring invoices failed", { error: error instanceof Error ? error.message : "unknown" })
  }

  try {
    summary.expensesCreated = await runRecurringExpenses(databases)
  } catch (error) {
    console.error("[cron] recurring expenses failed", { error: error instanceof Error ? error.message : "unknown" })
  }

  // One shared preload for reminders + digest (previously loaded twice).
  let preloaded: OpenInvoicesLoaded | undefined
  try {
    preloaded = await loadOpenInvoicesAndPayments(databases)
  } catch (error) {
    console.error("[cron] open-invoice preload failed", { error: error instanceof Error ? error.message : "unknown" })
  }

  try {
    summary.remindersSent = await runInvoiceReminders(databases, preloaded)
  } catch (error) {
    console.error("[cron] invoice reminders failed", { error: error instanceof Error ? error.message : "unknown" })
  }

  try {
    summary.digestSent = await runDailyDigest(databases, preloaded)
  } catch (error) {
    console.error("[cron] daily digest failed", { error: error instanceof Error ? error.message : "unknown" })
  }

  return summary
}
