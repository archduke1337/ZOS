import { AppError } from "@/lib/errors"
import { toCents } from "@/lib/finance/money"
import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"

export { toCents } from "@/lib/finance/money"

/**
 * Pure invoice/payment invariants.
 *
 * These rules used to live inside the transaction callbacks of `updateInvoice`
 * and `recordPayment`, which made them untestable. Keeping them here means the
 * money rules can be asserted without an Appwrite project, and every write path
 * shares one implementation.
 */

export type InvoiceStatus = Invoice["status"]

export type PaymentLike = Pick<InvoicePayment, "amount"> & { tdsAmount?: number | null }

/** Cash cents already received against an invoice (`amount` only, excludes TDS). */
export function paidCents(payments: PaymentLike[]): number {
  return payments.reduce((sum, payment) => sum + toCents(payment.amount), 0)
}

/**
 * Cents settled against an invoice: cash `amount` plus the TDS portion
 * (`tdsAmount`). TDS is tax the client withheld and deposited with the
 * government on the agency's behalf, so it settles the invoice exactly like
 * cash. Legacy rows may carry `tdsAmount` as null/undefined (or a non-finite
 * value from corrupt data): those count as zero.
 */
export function settledCents(payments: PaymentLike[]): number {
  return payments.reduce((sum, payment) => {
    const tds = Number(payment.tdsAmount ?? 0)
    return sum + toCents(Number(payment.amount) + (Number.isFinite(tds) ? tds : 0))
  }, 0)
}

/** Total credit-note cents for a set of credit rows (non-finite amounts count as zero). */
export function creditsTotalCents(credits: Array<{ amount?: number | null }>): number {
  return credits.reduce((sum, credit) => {
    const amount = Number(credit.amount ?? 0)
    return sum + (Number.isFinite(amount) ? toCents(amount) : 0)
  }, 0)
}

/** Cents still owed on an invoice, settled-based. One implementation for every charge path (staff link, portal link, webhook booking, UI). */
export function remainingCents(total: number, payments: PaymentLike[]): number {
  return toCents(total) - settledCents(payments)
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
  creditsCents = 0,
): InvoiceStatus {
  if (invoice.status === "cancelled") return "cancelled"
  // Credit notes settle the receivable exactly like payments (no cash moves).
  const settled = settledCents(payments) + creditsCents
  if (settled > 0) return settled >= toCents(invoice.total) ? "paid" : "partially_paid"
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

/**
 * A new payment may not push settled money past the invoice total. `paid` is
 * settled cents already recorded (cash + TDS), `total` is the invoice total
 * in cents, and `amount` is the settled amount of the new payment in rupees
 * (cash amount + its TDS portion).
 */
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
