import assert from "node:assert/strict"
import test from "node:test"
import { AppError } from "../lib/errors"
import {
  assertInvoiceTotalsEditable,
  assertPaymentWithinBalance,
  assertStatusTransition,
  assertTotalCoversPayments,
  paidCents,
  settledCents,
  statusAfterPaymentChange,
  toCents,
} from "../lib/finance/invoice-state"

/**
 * End-to-end exercise of the invoice/payment orchestration.
 *
 * The store below mirrors, step for step, the order used by
 * `recordPayment`, `deletePayment`, `recalculateInvoiceTotals` and
 * `updateInvoice` in `lib/appwrite/data-actions.ts`, and every state change
 * rolls back on throw the way a rejected transaction does. It verifies the
 * decision logic; it cannot verify Appwrite's transaction semantics.
 */

type Status = "draft" | "sent" | "paid" | "partially_paid" | "overdue" | "cancelled"

interface Invoice {
  $id: string
  status: Status
  total: number
  dueDate: string
}

interface Payment {
  $id: string
  invoice: string
  amount: number
  tdsAmount?: number | null
}

const TODAY = "2026-05-20"

function createStore(invoice: Invoice, items: { quantity: number; unitPrice: number }[], taxRate = 0, discount = 0) {
  const state = {
    invoice: { ...invoice },
    items: items.map((item) => ({ ...item })),
    payments: [] as Payment[],
    taxRate,
    discount,
    nextPaymentId: 1,
  }

  function snapshot() {
    return structuredClone({ invoice: state.invoice, payments: state.payments })
  }

  function restore(snap: ReturnType<typeof snapshot>) {
    state.invoice = snap.invoice
    state.payments = snap.payments
  }

  /** Mirrors withTransaction: any throw leaves the store untouched. */
  function transaction<T>(operation: () => T): T {
    const before = snapshot()
    try {
      return operation()
    } catch (error) {
      restore(before)
      throw error
    }
  }

  function syncStatus() {
    const next = statusAfterPaymentChange(state.invoice, state.payments, TODAY)
    if (next !== state.invoice.status) state.invoice.status = next
  }

  return {
    snapshot,
    restore,
    get invoice() {
      return state.invoice
    },
    get payments() {
      return state.payments
    },
    /** `recordPayment` */
    record(amount: number, tdsAmount?: number) {
      return transaction(() => {
        if (state.invoice.status === "cancelled") throw new AppError("invalid", "Cannot record payment on a cancelled invoice.")
        if (state.invoice.status === "draft") throw new AppError("invalid", "Mark the invoice as sent before recording payment.")
        assertPaymentWithinBalance({ paid: settledCents(state.payments), total: toCents(state.invoice.total), amount: amount + (tdsAmount ?? 0) })
        const payment: Payment = { $id: `p${state.nextPaymentId++}`, invoice: state.invoice.$id, amount, tdsAmount: tdsAmount || null }
        state.payments.push(payment)
        syncStatus()
        return payment
      })
    },
    /** `deletePayment` */
    deletePayment(id: string) {
      return transaction(() => {
        const payment = state.payments.find((entry) => entry.$id === id)
        if (!payment) throw new AppError("not_found")
        state.payments = state.payments.filter((entry) => entry.$id !== id)
        syncStatus()
      })
    },
    /** `recalculateInvoiceTotals` */
    recalculate(taxRate: number, discount: number) {
      return transaction(() => {
        assertInvoiceTotalsEditable(state.invoice.status)
        const subtotal = state.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
        const total = subtotal + subtotal * (taxRate / 100) - discount
        assertTotalCoversPayments({ paid: settledCents(state.payments), total: toCents(total) })
        state.invoice.total = Math.round(total * 100) / 100
        state.taxRate = taxRate
        state.discount = discount
        syncStatus()
        return state.invoice
      })
    },
    /** `updateInvoice` with a requested status */
    changeStatus(target: Status) {
      return transaction(() => {
        assertStatusTransition({
          currentStatus: state.invoice.status,
          targetStatus: target,
          paid: settledCents(state.payments),
          total: toCents(state.invoice.total),
        })
        state.invoice.status = target
        return state.invoice
      })
    },
  }
}

test("payment flow: partial, overpay rejection, full settlement, reversal", () => {
  const store = createStore({ $id: "inv1", status: "sent", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])

  store.record(40)
  assert.equal(store.invoice.status, "partially_paid")

  // Overpaying the remaining balance is refused and leaves no trace.
  const before = store.snapshot()
  assert.throws(() => store.record(60.01), /exceeds the remaining invoice balance/)
  assert.deepEqual(store.snapshot(), before)
  assert.equal(store.payments.length, 1)

  store.record(60)
  assert.equal(store.invoice.status, "paid")

  // Removing one payment returns the invoice to partially paid with the right balance.
  store.deletePayment("p2")
  assert.equal(store.invoice.status, "partially_paid")
  assert.equal(100 - paidCents(store.payments) / 100, 60)

  // Removing the last payment reopens the invoice.
  store.deletePayment("p1")
  assert.equal(store.payments.length, 0)
  assert.equal(store.invoice.status, "sent")
})

test("payment flow: a cancelled invoice refuses payments and stays terminal", () => {
  const store = createStore({ $id: "inv2", status: "sent", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])

  store.changeStatus("cancelled")
  assert.throws(() => store.record(10), /Cannot record payment on a cancelled invoice/)
  assert.throws(() => store.changeStatus("sent"), /cannot be reactivated/)
  assert.throws(() => store.recalculate(0, 0), /cannot be changed/)
  assert.equal(store.invoice.status, "cancelled")
})

test("payment flow: cancelling money already received requires reversing it first", () => {
  const store = createStore({ $id: "inv3", status: "sent", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])
  store.record(40)

  assert.throws(() => store.changeStatus("cancelled"), /Reverse payments before cancelling/)
  store.deletePayment("p1")
  assert.doesNotThrow(() => store.changeStatus("cancelled"))
})

test("payment flow: a draft cannot accept money and paid is exact-coverage only", () => {
  const store = createStore({ $id: "inv4", status: "draft", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])
  assert.throws(() => store.record(10), /Mark the invoice as sent/)
  store.changeStatus("sent")
  assert.throws(() => store.changeStatus("paid"), /without exact recorded payments/)
})

test("payment flow: totals may not drop below money received", () => {
  const store = createStore({ $id: "inv5", status: "sent", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])
  store.record(90)

  const before = store.snapshot()
  assert.throws(() => store.recalculate(0, 50), /below amount paid/)
  assert.deepEqual(store.snapshot(), before)
  assert.equal(store.invoice.total, 100)

  // A smaller discount that keeps the balance above what was received is allowed.
  store.recalculate(0, 10)
  assert.equal(store.invoice.total, 90)
  assert.equal(store.invoice.status, "paid")
})

test("payment flow: an overdue reopening flips to overdue rather than sent", () => {
  const store = createStore({ $id: "inv6", status: "sent", total: 100, dueDate: "2026-05-01" }, [{ quantity: 1, unitPrice: 100 }])
  store.record(100)
  assert.equal(store.invoice.status, "paid")
  store.deletePayment("p1")
  // With no payments left and a past due date the invoice is overdue, not sent.
  assert.equal(store.invoice.status, "overdue")
})

test("payment flow: cash plus TDS settles the invoice and the guard counts both", () => {
  const store = createStore({ $id: "inv7", status: "sent", total: 100, dueDate: "2026-05-30" }, [{ quantity: 1, unitPrice: 100 }])

  store.record(40, 10)
  assert.equal(store.invoice.status, "partially_paid")
  assert.equal(paidCents(store.payments), 4000)
  assert.equal(settledCents(store.payments), 5000)

  // Cash 50 + TDS 11 would settle 111 against a 100 invoice: refused, no trace.
  const before = store.snapshot()
  assert.throws(() => store.record(50, 11), /exceeds the remaining invoice balance/)
  assert.deepEqual(store.snapshot(), before)

  store.record(40, 10)
  assert.equal(store.invoice.status, "paid")
  assert.equal(settledCents(store.payments), 10000)

  // Reversing a TDS-bearing payment reopens the settled remainder.
  store.deletePayment("p2")
  assert.equal(store.invoice.status, "partially_paid")
  assert.equal(settledCents(store.payments), 5000)
})
