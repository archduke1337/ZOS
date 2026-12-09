import assert from "node:assert/strict"
import test from "node:test"
import { buildUpiDeepLink, isValidUpiId } from "../lib/payments/upi"
import { publicPaymentProviders, readPaymentsConfig } from "../lib/payments/config"
import { buildRazorpayPayload, razorpayReferenceId } from "../lib/payments/razorpay"

test("UPI deep links prefill amount and invoice reference", () => {
  const link = buildUpiDeepLink({ upiId: "agency@okaxis", amount: 1500.5, invoiceNumber: "INV-26-01", payeeName: "Zocav Studios" })
  const url = new URL(link)
  assert.equal(url.protocol, "upi:")
  assert.equal(url.searchParams.get("pa"), "agency@okaxis")
  assert.equal(url.searchParams.get("am"), "1500.50")
  assert.equal(url.searchParams.get("cu"), "INR")
  assert.equal(url.searchParams.get("tn"), "INV-26-01")
  assert.equal(url.searchParams.get("pn"), "Zocav Studios")
})

test("UPI builder rejects invalid ids and amounts", () => {
  assert.equal(isValidUpiId("agency@okaxis"), true)
  assert.equal(isValidUpiId("not-a-upi-id"), false)
  assert.throws(() => buildUpiDeepLink({ upiId: "bad", amount: 1 }))
  assert.throws(() => buildUpiDeepLink({ upiId: "agency@okaxis", amount: 0 }))
  assert.throws(() => buildUpiDeepLink({ upiId: "agency@okaxis", amount: Number.NaN }))
})

test("razorpay payload uses paise, a bounded reference, and the remaining balance", () => {
  const payload = buildRazorpayPayload(
    { invoiceId: "665f1a2b3c4d5e6f7a8b9c0d1", invoiceNumber: "INV-1", amount: 1250.25, customerName: "Acme", customerEmail: "a@example.com" },
    "https://agency.example.com/invoices",
  )
  assert.equal(payload.amount, 125025)
  assert.equal(payload.currency, "INR")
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
})

test("gateway config is off until both credentials exist, and never leaks secrets", () => {
  const off = readPaymentsConfig({})
  assert.deepEqual(publicPaymentProviders(off), [
    { id: "upi", name: "UPI", configured: true },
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
