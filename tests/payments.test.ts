import assert from "node:assert/strict"
import test from "node:test"
import { publicPaymentProviders, readPaymentsConfig } from "../lib/payments/config"
import { buildRazorpayPayload, razorpayReferenceId } from "../lib/payments/razorpay"

test("razorpay payload uses paise, a bounded reference, and the remaining balance", () => {
  const payload = buildRazorpayPayload(
    { invoiceId: "665f1a2b3c4d5e6f7a8b9c0d1", invoiceNumber: "INV-1", amount: 1250.25, customerName: "Acme", customerEmail: "a@example.com" },
    "https://agency.example.com/invoices",
  )
  assert.equal(payload.amount, 125025)
  assert.equal(payload.currency, "INR")
  assert.equal("upi_link" in payload, false)
  // Every method is explicitly requested per-link so a dashboard payment
  // configuration cannot hide UPI/wallets on links we issue.
  assert.deepEqual(payload.options, { checkout: { method: { card: true, netbanking: true, upi: true, wallet: true } } })
  assert.equal(payload.accept_partial, false)
  assert.equal(payload.reference_id.length <= 40, true)
  assert.equal(payload.callback_url, "https://agency.example.com/invoices")
  assert.equal(payload.callback_method, "get")
  assert.deepEqual(payload.customer, { name: "Acme", email: "a@example.com" })
  assert.equal(razorpayReferenceId("x".repeat(100)).length, 40)
  assert.notEqual(razorpayReferenceId("invoice123"), razorpayReferenceId("invoice123"))

  const bare = buildRazorpayPayload(
    { invoiceId: "inv1", invoiceNumber: "INV-2", amount: 10 },
    "https://example.com/invoices",
  )
  assert.equal("customer" in bare, false)
  assert.equal("notify" in bare, false)

  const notified = buildRazorpayPayload(
    { invoiceId: "inv1", invoiceNumber: "INV-2", amount: 10, customerName: "Acme", customerEmail: "a@example.com", customerPhone: "9876543210", notifyCustomer: true },
    "https://example.com/invoices",
  )
  assert.deepEqual(notified.customer, { name: "Acme", email: "a@example.com", contact: "+919876543210" })
  assert.deepEqual(notified.notify, { sms: true, email: true, whatsapp: true })
  assert.equal(notified.reminder_enable, true)
  // The API field is expire_by (not expires_by); verified live against Razorpay.
  assert.equal(typeof notified.expire_by, "number")
  assert.equal("expires_by" in notified, false)
})

test("gateway config is off until both credentials exist, and never leaks secrets", () => {
  const off = readPaymentsConfig({})
  assert.deepEqual(publicPaymentProviders(off), [
    { id: "razorpay", name: "Razorpay", configured: false },
  ])

  const partial = readPaymentsConfig({ RAZORPAY_KEY_ID: "rzp_test_x" })
  assert.equal(partial.razorpay.configured, false)

  const on = readPaymentsConfig({
    RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "secret-value",
  })
  assert.equal(on.razorpay.configured, true)
  const serialized = JSON.stringify(publicPaymentProviders(on))
  assert.equal(serialized.includes("secret-value"), false)
})
