import { AppError } from "@/lib/errors"
import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"

/**
 * Pure invoice/payment invariants.
 *
 * These rules used to live inside the transaction callbacks of `updateInvoice`
 * and `recordPayment`, which made them untestable. Keeping them here means the
 * money rules can be asserted without an Appwrite project, and every write path
 * shares one implementation.
 */

export type InvoiceStatus = Invoice["status"]

export type PaymentLike = Pick<InvoicePayment, "amount">

export function toCents(amount: number): number {
  // Same epsilon nudge as roundMoney (lib/finance/documents.ts) so the two
  // rounding paths can never disagree by a cent on values like 1.005.
  return Math.round(amount * (1 + Number.EPSILON) * 100)
}

/** Cents already received against an invoice. */
export function paidCents(payments: PaymentLike[]): number {
  return payments.reduce((sum, payment) => sum + toCents(payment.amount), 0)
}

/** Cents still owed on an invoice. One implementation for every charge path (staff link, portal link, webhook booking, UI). */
export function remainingCents(total: number, payments: PaymentLike[]): number {
  return toCents(total) - paidCents(payments)
}

/** Month/day comparison that is stable for stored ISO date-times. */
export function isPastDue(dueDate: string | null | undefined, today: string): boolean {
  if (!dueDate) return false
  return dueDate.slice(0, 10) < today
}

/**
 * Status to apply after payments change. Never derives `draft`: paying an
 * invoice does not implicitly issue it.
 */
export function statusAfterPaymentChange(
  invoice: Pick<Invoice, "status" | "total" | "dueDate">,
  payments: PaymentLike[],
  today: string,
): InvoiceStatus {
  if (invoice.status === "cancelled") return "cancelled"
  const paid = paidCents(payments)
  if (paid > 0) return paid >= toCents(invoice.total) ? "paid" : "partially_paid"
  if (invoice.status === "paid" || invoice.status === "partially_paid") {
    return isPastDue(invoice.dueDate, today) ? "overdue" : "sent"
  }
  return invoice.status
}

/**
 * Guard a requested status change. `draft` cannot be entered while money has
 * been received, `paid` requires exact coverage, and cancelled invoices are
 * terminal.
 */
export function assertStatusTransition({
  currentStatus,
  targetStatus,
  paid,
  total,
}: {
  currentStatus: InvoiceStatus
  targetStatus: InvoiceStatus
  paid: number
  total: number
}) {
  if (paid > total) throw new AppError("invalid", "Payments already recorded exceed the invoice total.")
  if (targetStatus === "cancelled") {
    if (paid > 0) throw new AppError("invalid", "Reverse payments before cancelling this invoice.")
    return
  }
  // Cancelled is terminal even for zero-total invoices, where paid === total
  // would otherwise satisfy the paid check below and resurrect the invoice.
  if (currentStatus === "cancelled") {
    throw new AppError("invalid", "Cancelled invoices cannot be reactivated.")
  }
  if (targetStatus === "paid") {
    if (paid !== total) throw new AppError("invalid", "Cannot mark an invoice paid without exact recorded payments.")
    return
  }
  if (targetStatus === "partially_paid" && !(paid > 0 && paid < total)) {
    throw new AppError("invalid", "Partially paid requires a payment smaller than the invoice total.")
  }
  if (targetStatus === "draft" && paid > 0) {
    throw new AppError("invalid", "Cannot return an invoice with payments to draft.")
  }
  if (currentStatus === "paid") {
    throw new AppError("invalid", "Remove recorded payments before changing paid invoice status.")
  }
  if (targetStatus === "sent" || targetStatus === "overdue") {
    if (paid === total && total > 0) throw new AppError("invalid", "Invoice is already fully paid.")
    if (paid > 0 && paid < total) throw new AppError("invalid", "Invoice with payments must remain partially paid.")
  }
}

/** A new payment may not push received money past the invoice total. */
export function assertPaymentWithinBalance({ paid, total, amount }: { paid: number; total: number; amount: number }) {
  if (toCents(amount) <= 0) throw new AppError("invalid", "Amount must be greater than 0.")
  if (paid + toCents(amount) > total) throw new AppError("invalid", "Payment exceeds the remaining invoice balance.")
}

/** Totals may not fall below money already received. */
export function assertTotalCoversPayments({ paid, total }: { paid: number; total: number }) {
  if (paid > total) throw new AppError("invalid", "Cannot reduce invoice total below amount paid.")
}

/**
 * Money fields (items, tax, discount) are frozen once an invoice is settled:
 * editing a paid invoice would silently reopen a bill the client already
 * paid. Reverse the payments first, then correct the totals.
 */
export function assertInvoiceTotalsEditable(status: InvoiceStatus) {
  if (status === "cancelled") throw new AppError("invalid", "Cancelled invoice totals cannot be changed.")
  if (status === "paid") throw new AppError("invalid", "A paid invoice's totals cannot be changed. Reverse the recorded payments first.")
}
