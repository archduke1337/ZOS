import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"
import { relationId } from "@/lib/appwrite/activity-project"
import { isPastDue, settledCents, toCents } from "./invoice-state"
import { utcTodayKey } from "@/lib/dates"

export type PaymentEntry = Pick<InvoicePayment, "$id" | "amount" | "paymentDate" | "invoice"> & { tdsAmount?: number | null }

export type CreditEntry = { invoiceId?: string | null; amount?: number | null }

/**
 * Aggregates over invoices/payments/credit notes (single-currency INR
 * system). `collected` is cash actually received (`amount` only); balances
 * settle with TDS and credit notes too, so outstanding is invoiced minus
 * (cash + TDS + credits).
 */
export function summarizeCollections(invoices: Invoice[], payments: PaymentEntry[], credits: CreditEntry[] = [], today = utcTodayKey()) {
  const settledByInvoice = new Map<string, number>()
  let collected = 0
  for (const payment of payments) {
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) continue
    const amount = toCents(payment.amount)
    const settled = settledCents([payment])
    settledByInvoice.set(invoiceId, (settledByInvoice.get(invoiceId) ?? 0) + settled)
    collected += amount
  }

  const creditsByInvoice = new Map<string, number>()
  for (const credit of credits) {
    if (!credit.invoiceId) continue
    const amount = Number(credit.amount ?? 0)
    if (Number.isFinite(amount)) creditsByInvoice.set(credit.invoiceId, (creditsByInvoice.get(credit.invoiceId) ?? 0) + toCents(amount))
  }

  let invoiced = 0
  let outstanding = 0
  let overdue = 0
  for (const invoice of invoices) {
    if (invoice.status !== "draft" && invoice.status !== "cancelled") invoiced += toCents(invoice.total)
    if (!["sent", "overdue", "partially_paid"].includes(invoice.status)) continue
    const covered = (settledByInvoice.get(invoice.$id) ?? 0) + (creditsByInvoice.get(invoice.$id) ?? 0)
    const balance = Math.max(0, toCents(invoice.total) - covered)
    outstanding += balance
    if (invoice.status === "overdue" || isPastDue(invoice.dueDate, today)) overdue += balance
  }
  return { invoiced: invoiced / 100, collected: collected / 100, outstanding: outstanding / 100, overdue: overdue / 100 }
}

export function collectionChange(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : null
}
