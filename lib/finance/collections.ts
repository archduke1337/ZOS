import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"
import { relationId } from "@/lib/appwrite/activity-project"
import { toCents } from "./invoice-state"
import { utcTodayKey } from "@/lib/dates"

export type PaymentEntry = Pick<InvoicePayment, "$id" | "amount" | "paymentDate" | "invoice">

export function summarizeCollections(invoices: Invoice[], payments: PaymentEntry[], today = utcTodayKey()) {
  const paidByInvoice = new Map<string, number>()
  let collected = 0
  for (const payment of payments) {
    const amount = toCents(payment.amount)
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) continue
    paidByInvoice.set(invoiceId, (paidByInvoice.get(invoiceId) ?? 0) + amount)
    collected += amount
  }

  let invoiced = 0
  let outstanding = 0
  let overdue = 0
  for (const invoice of invoices) {
    if (invoice.status !== "draft" && invoice.status !== "cancelled") invoiced += toCents(invoice.total)
    if (!["sent", "overdue", "partially_paid"].includes(invoice.status)) continue
    const balance = Math.max(0, toCents(invoice.total) - (paidByInvoice.get(invoice.$id) ?? 0))
    outstanding += balance
    if (invoice.status === "overdue" || invoice.dueDate?.slice(0, 10) < today) overdue += balance
  }
  return { invoiced: invoiced / 100, collected: collected / 100, outstanding: outstanding / 100, overdue: overdue / 100 }
}

export function collectionChange(current: number, previous: number) {
  return previous > 0 ? ((current - previous) / previous) * 100 : null
}
