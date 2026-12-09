import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"
import { relationId } from "@/lib/appwrite/activity-project"
import { settledCents, toCents } from "./invoice-state"
import { utcTodayKey } from "@/lib/dates"

export type PaymentEntry = Pick<InvoicePayment, "$id" | "amount" | "paymentDate" | "invoice"> & { tdsAmount?: number | null }

export function summarizeCollections(invoices: Invoice[], payments: PaymentEntry[], today = utcTodayKey()) {
  // `collected` is cash actually received (`amount` only); balances settle
  // with TDS too, so outstanding is invoiced minus settled (cash + TDS).
  const settledByInvoice = new Map<string, number>()
  let collected = 0
  for (const payment of payments) {
    const amount = toCents(payment.amount)
    const settled = settledCents([payment])
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) continue
    settledByInvoice.set(invoiceId, (settledByInvoice.get(invoiceId) ?? 0) + settled)
    collected += amount
  }

  let invoiced = 0
  let outstanding = 0
  let overdue = 0
  for (const invoice of invoices) {
    if (invoice.status !== "draft" && invoice.status !== "cancelled") invoiced += toCents(invoice.total)
    if (!["sent", "overdue", "partially_paid"].includes(invoice.status)) continue
    const balance = Math.max(0, toCents(invoice.total) - (settledByInvoice.get(invoice.$id) ?? 0))
    outstanding += balance
    if (invoice.status === "overdue" || invoice.dueDate?.slice(0, 10) < today) overdue += balance
  }
  return { invoiced: invoiced / 100, collected: collected / 100, outstanding: outstanding / 100, overdue: overdue / 100 }
}

export function collectionChange(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : null
}
