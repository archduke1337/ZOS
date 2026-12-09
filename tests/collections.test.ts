import assert from "node:assert/strict"
import test from "node:test"
import type { Invoice } from "../lib/appwrite/types"
import { collectionChange, summarizeCollections } from "../lib/finance/collections"

test("calculates remaining balances and includes partial payments in cash received", () => {
  const invoices = [
    { $id: "partial", total: 125.24, dueDate: "2026-12-04", status: "partially_paid" },
    { $id: "draft", total: 80, dueDate: "2026-12-04", status: "draft" },
    { $id: "cancelled", total: 100, dueDate: "2026-12-04", status: "cancelled" },
    { $id: "legacy-paid", total: 50, dueDate: "2026-12-04", status: "paid" },
    { $id: "due-today", total: 20, dueDate: "2026-12-05", status: "sent" },
  ] as Invoice[]
  const summary = summarizeCollections(invoices, [
    { $id: "p1", invoice: "partial", amount: 30.23, paymentDate: "2026-12-03" },
    { $id: "p2", invoice: "partial", amount: 10.01, paymentDate: "2026-12-04" },
  ], "2026-12-05")
  assert.deepEqual(summary, { invoiced: 195.24, collected: 40.24, outstanding: 105, overdue: 85 })
})

test("TDS settles balances without inflating cash collected", () => {
  const invoices = [
    { $id: "tds-partial", total: 100, dueDate: "2026-12-01", status: "partially_paid" },
    { $id: "tds-full", total: 50, dueDate: "2026-12-10", status: "sent" },
  ] as Invoice[]
  const summary = summarizeCollections(invoices, [
    { $id: "p1", invoice: "tds-partial", amount: 80, tdsAmount: 10, paymentDate: "2026-12-03" },
    { $id: "p2", invoice: "tds-full", amount: 45, tdsAmount: 5, paymentDate: "2026-12-03" },
    { $id: "p3", invoice: "tds-full", amount: 0, tdsAmount: null, paymentDate: "2026-12-03" },
  ], "2026-12-05")
  // Collected is cash only (80 + 45); outstanding/overdue are settled-based:
  // tds-partial owes 100 - 90 = 10 (past due), tds-full owes 50 - 50 = 0.
  assert.deepEqual(summary, { invoiced: 150, collected: 125, outstanding: 10, overdue: 10 })
})

test("reports change only when there is a previous-period denominator", () => {
  assert.equal(collectionChange(150, 100), 50)
  assert.equal(collectionChange(0, 100), -100)
  assert.equal(collectionChange(150, 0), null)
})
