import assert from "node:assert/strict"
import test from "node:test"
import { createHmac } from "node:crypto"
import { mapGatewayMethod, parseRazorpayPaymentLinkPaid, verifyRazorpaySignature } from "../lib/payments/webhook"

const SECRET = "whsec_test_123"

function sign(body: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(body).digest("hex")
}

const paidFixture = {
  event: "payment_link.paid",
  payload: {
    payment_link: {
      entity: {
        id: "plink_ABC123",
        status: "paid",
        amount: 150000,
        amount_paid: 150000,
        reference_id: "zus-665f1a2b3c4d5e6f7a8b9c0d",
        notes: { invoice_id: "665f1a2b3c4d5e6f7a8b9c0d", invoice_number: "INV-26-01" },
      },
    },
    payment: {
      entity: {
        id: "pay_XYZ789",
        amount: 150000,
        method: "upi",
        created_at: 1765000000,
      },
    },
  },
}

test("razorpay signature verifies only the exact signed body", () => {
  const body = JSON.stringify(paidFixture)
  assert.equal(verifyRazorpaySignature(body, sign(body), SECRET), true)
  assert.equal(verifyRazorpaySignature(body, sign(body, "wrong-secret"), SECRET), false)
  assert.equal(verifyRazorpaySignature(body + " ", sign(body), SECRET), false)
  assert.equal(verifyRazorpaySignature(body, "", SECRET), false)
  assert.equal(verifyRazorpaySignature(body, sign(body), ""), false)
})

test("payment_link.paid payloads parse into a gateway payment", () => {
  const parsed = parseRazorpayPaymentLinkPaid(paidFixture)
  assert.deepEqual(parsed, {
    invoiceId: "665f1a2b3c4d5e6f7a8b9c0d",
    providerPaymentId: "pay_XYZ789",
    providerLinkId: "plink_ABC123",
    amountPaise: 150000,
    method: "upi",
    paidAt: new Date(1765000000 * 1000).toISOString(),
  })
})

test("reference_id is the fallback when notes are absent", () => {
  const fixture = structuredClone(paidFixture) as typeof paidFixture
  delete (fixture.payload.payment_link.entity.notes as Record<string, unknown> | undefined)?.invoice_id
  const parsed = parseRazorpayPaymentLinkPaid(fixture)
  assert.equal(parsed?.invoiceId, "665f1a2b3c4d5e6f7a8b9c0d")
})

test("malformed payloads parse to null instead of throwing", () => {
  for (const bad of [null, undefined, "x", 42, {}, { payload: {} }, { event: "payment_link.paid", payload: { payment: { entity: { id: "pay_1" } } } }]) {
    assert.equal(parseRazorpayPaymentLinkPaid(bad), null)
  }
})

test("gateway methods map onto the invoice payment methods", () => {
  assert.equal(mapGatewayMethod("upi"), "upi")
  assert.equal(mapGatewayMethod("card"), "card")
  assert.equal(mapGatewayMethod("netbanking"), "bank_transfer")
  assert.equal(mapGatewayMethod("wallet"), "other")
  assert.equal(mapGatewayMethod("emi"), "other")
})
