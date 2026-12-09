import assert from "node:assert/strict"
import test from "node:test"
import type { Invoice } from "../lib/appwrite/types"
import {
  assertInvoiceTotalsEditable,
  assertPaymentWithinBalance,
  assertStatusTransition,
  assertTotalCoversPayments,
  isPastDue,
  paidCents,
  remainingCents,
  settledCents,
  statusAfterPaymentChange,
  toCents,
} from "../lib/finance/invoice-state"
import { AppError } from "../lib/errors"

const TODAY = "2026-05-20"

function assertInvalid(operation: () => unknown, message: RegExp) {
  assert.throws(operation, (error: unknown) => {
    assert.ok(error instanceof AppError)
    assert.equal(error.code, "invalid")
    assert.match(error.message, message)
    return true
  })
}

test("money converts to integer cents and sums without float drift", () => {
  assert.equal(toCents(0.1 + 0.2), 30)
  assert.equal(paidCents([{ amount: 0.1 }, { amount: 0.2 }]), 30)
  assert.equal(paidCents([]), 0)
  assert.equal(remainingCents(100, [{ amount: 40 }]), 6000)
  assert.equal(remainingCents(100, []), 10000)
  assert.equal(remainingCents(0.3, [{ amount: 0.1 }, { amount: 0.2 }]), 0)
})

test("settled cents count cash plus TDS while paid cents stay cash only", () => {
  assert.equal(paidCents([{ amount: 90, tdsAmount: 10 }]), 9000)
  assert.equal(settledCents([{ amount: 90, tdsAmount: 10 }]), 10000)
  assert.equal(settledCents([{ amount: 40, tdsAmount: 2.5 }, { amount: 10 }]), 5250)
  assert.equal(remainingCents(100, [{ amount: 90, tdsAmount: 10 }]), 0)
  assert.equal(remainingCents(100, [{ amount: 90, tdsAmount: 5 }]), 500)
})

test("legacy rows with missing, null, or non-finite TDS settle as cash only", () => {
  assert.equal(settledCents([{ amount: 40 }]), 4000)
  assert.equal(settledCents([{ amount: 40, tdsAmount: null }]), 4000)
  assert.equal(settledCents([{ amount: 40, tdsAmount: undefined }]), 4000)
  assert.equal(settledCents([{ amount: 40, tdsAmount: Number.NaN }]), 4000)
  assert.equal(settledCents([{ amount: 40, tdsAmount: Number.POSITIVE_INFINITY }]), 4000)
  assert.equal(remainingCents(100, [{ amount: 40, tdsAmount: null }]), 6000)
})

test("payment status derives paid, partially paid, and reverts to sent or overdue", () => {
  const invoice = { status: "sent", total: 100, dueDate: "2026-05-30" } as Invoice
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 100 }], TODAY), "paid")
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 40 }], TODAY), "partially_paid")
  const overdue = { ...invoice, status: "partially_paid" } as Invoice
  assert.equal(statusAfterPaymentChange(overdue, [], TODAY), "sent")
  assert.equal(statusAfterPaymentChange(overdue, [], "2026-06-01"), "overdue")
})

test("status settles to paid via amount plus TDS and stays partial below the total", () => {
  const invoice = { status: "sent", total: 100, dueDate: "2026-05-30" } as Invoice
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 90, tdsAmount: 10 }], TODAY), "paid")
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 90, tdsAmount: 5 }], TODAY), "partially_paid")
  // Legacy rows without a TDS portion behave exactly as before.
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 90, tdsAmount: null }], TODAY), "partially_paid")
})

test("a cancelled invoice keeps its status no matter what payments do", () => {
  const invoice = { status: "cancelled", total: 100, dueDate: "2026-05-30" } as Invoice
  assert.equal(statusAfterPaymentChange(invoice, [], TODAY), "cancelled")
  assert.equal(statusAfterPaymentChange(invoice, [{ amount: 100 }], TODAY), "cancelled")
})

test("paid requires exact coverage and partially paid requires a shortfall", () => {
  assert.doesNotThrow(() => assertStatusTransition({ currentStatus: "sent", targetStatus: "paid", paid: 10000, total: 10000 }))
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "sent", targetStatus: "paid", paid: 9999, total: 10000 }),
    /without exact recorded payments/,
  )
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "sent", targetStatus: "partially_paid", paid: 10000, total: 10000 }),
    /Partially paid requires/,
  )
})

test("cancelling requires reversing payments and cancelled invoices stay terminal", () => {
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "sent", targetStatus: "cancelled", paid: 100, total: 1000 }),
    /Reverse payments before cancelling/,
  )
  assert.doesNotThrow(() => assertStatusTransition({ currentStatus: "sent", targetStatus: "cancelled", paid: 0, total: 1000 }))
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "cancelled", targetStatus: "sent", paid: 0, total: 1000 }),
    /cannot be reactivated/,
  )
})

test("paid invoices cannot be moved back without removing payments", () => {
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "paid", targetStatus: "sent", paid: 1000, total: 1000 }),
    /Remove recorded payments/,
  )
})

test("over-received invoices are rejected before any status rule", () => {
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "sent", targetStatus: "sent", paid: 1001, total: 1000 }),
    /exceed the invoice total/,
  )
})

test("draft cannot be re-entered while money is recorded", () => {
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "sent", targetStatus: "draft", paid: 100, total: 1000 }),
    /Cannot return an invoice with payments to draft/,
  )
})

test("a payment may not overshoot the remaining balance", () => {
  assert.doesNotThrow(() => assertPaymentWithinBalance({ paid: 4000, total: 10000, amount: 60 }))
  assertInvalid(
    () => assertPaymentWithinBalance({ paid: 4000, total: 10000, amount: 60.01 }),
    /exceeds the remaining invoice balance/,
  )
  assertInvalid(() => assertPaymentWithinBalance({ paid: 0, total: 10000, amount: 0 }), /greater than 0/)
})

test("balance guard treats paid as settled cents and the new amount as cash plus TDS", () => {
  const settledBefore = settledCents([{ amount: 85, tdsAmount: 10 }])
  assert.equal(settledBefore, 9500)
  assert.doesNotThrow(() => assertPaymentWithinBalance({ paid: settledBefore, total: 10000, amount: 4 + 1 }))
  assertInvalid(
    () => assertPaymentWithinBalance({ paid: settledBefore, total: 10000, amount: 4 + 1.01 }),
    /exceeds the remaining invoice balance/,
  )
})

test("totals may not fall below money already received, and cancelled totals are frozen", () => {
  assert.doesNotThrow(() => assertTotalCoversPayments({ paid: 5000, total: 5000 }))
  assertInvalid(
    () => assertTotalCoversPayments({ paid: 5001, total: 5000 }),
    /below amount paid/,
  )
  assertInvalid(() => assertInvoiceTotalsEditable("cancelled"), /cannot be changed/)
  assert.doesNotThrow(() => assertInvoiceTotalsEditable("sent"))
})

test("paid invoice totals are frozen, and a cancelled zero invoice cannot resurrect as paid", () => {
  assertInvalid(() => assertInvoiceTotalsEditable("paid"), /paid invoice/)
  assertInvalid(
    () => assertStatusTransition({ currentStatus: "cancelled", targetStatus: "paid", paid: 0, total: 0 }),
    /Cancelled invoices cannot/,
  )
  assert.equal(toCents(1.005), 101)
})

test("past-due comparison ignores the time component and missing dates", () => {
  assert.equal(isPastDue("2026-05-19T18:30:00.000+00:00", TODAY), true)
  assert.equal(isPastDue("2026-05-20T00:00:00.000+00:00", TODAY), false)
  assert.equal(isPastDue(null, TODAY), false)
})
