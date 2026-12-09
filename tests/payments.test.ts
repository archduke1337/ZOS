import assert from "node:assert/strict"
import test from "node:test"
import { buildUpiDeepLink, isValidUpiId } from "../lib/payments/upi"
import { publicPaymentProviders, readPaymentsConfig } from "../lib/payments/config"
import { buildRazorpayPayload, razorpayReferenceId } from "../lib/payments/razorpay"
import { buildEasebuzzHash, easebuzzTxnId } from "../lib/payments/easebuzz"
import { createHash } from "node:crypto"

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

test("easebuzz hash follows the documented pipe sequence", () => {
  const expected = createHash("sha512")
    .update(["MERCHANT", "txn123", "100.00", "Invoice INV-1", "Ada", "ada@example.com", "", "", "", "", "", "", "", "", "", "", "SALTVALUE"].join("|"))
    .digest("hex")
  const hash = buildEasebuzzHash({
    key: "MERCHANT", txnid: "txn123", amount: 100, productinfo: "Invoice INV-1", firstname: "Ada", email: "ada@example.com", salt: "SALTVALUE",
  })
  assert.equal(hash, expected)
  assert.match(hash, /^[0-9a-f]{128}$/)
})

test("easebuzz txnid is unique per call and bounded", () => {
  const a = easebuzzTxnId("665f1a2b3c4d5e6f7a8b", new Date(1000))
  const b = easebuzzTxnId("665f1a2b3c4d5e6f7a8b", new Date(2000))
  assert.notEqual(a, b)
  assert.ok(a.length <= 25)
})

test("gateway config is off until both credentials exist, and never leaks secrets", () => {
  const off = readPaymentsConfig({})
  assert.deepEqual(publicPaymentProviders(off), [
    { id: "upi", name: "UPI", configured: true },
    { id: "razorpay", name: "Razorpay", configured: false },
    { id: "easebuzz", name: "Easebuzz", configured: false },
  ])

  const partial = readPaymentsConfig({ RAZORPAY_KEY_ID: "rzp_test_x" })
  assert.equal(partial.razorpay.configured, false)

  const on = readPaymentsConfig({
    RAZORPAY_KEY_ID: "rzp_test_x", RAZORPAY_KEY_SECRET: "secret-value",
    EASEBUZZ_MERCHANT_KEY: "mk", EASEBUZZ_SALT: "salt-value", EASEBUZZ_ENV: "production",
  })
  assert.equal(on.razorpay.configured, true)
  assert.equal(on.easebuzz.configured, true)
  assert.equal(on.easebuzz.testMode, false)
  const serialized = JSON.stringify(publicPaymentProviders(on))
  assert.equal(serialized.includes("secret-value"), false)
  assert.equal(serialized.includes("salt-value"), false)
})
