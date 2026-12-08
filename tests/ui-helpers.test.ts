import assert from "node:assert/strict"
import test from "node:test"
import { formatDate, formatDateTime, localDateKey, localToday, parseDateValue } from "../lib/dates"
import { formatCompactCurrency } from "../lib/finance/money"
import { initials } from "../lib/ui/names"
import { clientNameFor, getStatusMeta, invoiceStatusConfig } from "../lib/ui/status"
import { actionErrorMessage } from "../lib/ui/action-error"

test("date-only strings parse at local noon so the rendered day never shifts west of UTC", () => {
  const date = parseDateValue("2026-12-05")
  assert.ok(date)
  assert.equal(date.getDate(), 5)
  assert.equal(date.getHours(), 12)
  assert.equal(formatDate("2026-12-05", "en-US"), date.toLocaleDateString("en-US"))
})

test("invalid and empty dates format as an em dash", () => {
  assert.equal(formatDate("banana"), "—")
  assert.equal(formatDate(null), "—")
  assert.equal(formatDate(undefined), "—")
  assert.equal(formatDateTime(""), "—")
  assert.equal(parseDateValue(""), null)
})

test("localToday and localDateKey use local calendar days", () => {
  assert.equal(localToday(new Date(2026, 11, 5, 23, 30)), "2026-12-05")
  assert.equal(localDateKey("2026-12-05"), "2026-12-05")
  assert.equal(localDateKey("2026-12-05T00:00:00.000Z"), localDateKey(new Date("2026-12-05T00:00:00.000Z")))
  assert.equal(localDateKey("banana"), "")
})

test("compact currency scales to Cr, L, and K", () => {
  assert.equal(formatCompactCurrency(15000000), "₹1.5Cr")
  assert.equal(formatCompactCurrency(250000), "₹2.5L")
  assert.equal(formatCompactCurrency(1500), "₹1.5K")
  assert.equal(formatCompactCurrency(999), "₹999")
  assert.equal(formatCompactCurrency(Number.NaN), "₹0")
})

test("initials take the first two words, uppercased", () => {
  assert.equal(initials("Ada Lovelace"), "AL")
  assert.equal(initials("ada"), "A")
  assert.equal(initials("  Grace   Hopper  "), "GH")
  assert.equal(initials(""), "?")
  assert.equal(initials(null), "?")
})

test("clientNameFor handles ids, expanded relations, and missing clients", () => {
  const clients = [{ $id: "c1", name: "Acme" }]
  assert.equal(clientNameFor(clients, "c1"), "Acme")
  assert.equal(clientNameFor(clients, { $id: "c1" }), "Acme")
  assert.equal(clientNameFor(clients, "missing"), "Unknown Client")
  assert.equal(clientNameFor(clients, null), "No Client")
})

test("status meta falls back deterministically and action errors surface messages", () => {
  assert.equal(getStatusMeta(invoiceStatusConfig, "overdue", "draft").label, "Overdue")
  assert.equal(getStatusMeta(invoiceStatusConfig, "weird", "draft").label, "Draft")
  assert.equal(actionErrorMessage(new Error("Payment exceeds the remaining balance."), "Failed"), "Payment exceeds the remaining balance.")
  assert.equal(actionErrorMessage("boom", "Failed"), "Failed")
  assert.equal(actionErrorMessage(new Error(""), "Failed"), "Failed")
})
