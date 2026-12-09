import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Razorpay webhook verification and payload parsing.
 *
 * Razorpay signs the *raw* request body with HMAC-SHA256 using the webhook
 * secret and sends it in `x-razorpay-signature`. Verification must happen
 * before any parsing or state change: the browser callback parameters are
 * never trusted, only this signature proves the gateway sent the event.
 */
export function verifyRazorpaySignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  if (!signature || !webhookSecret) return false
  const expected = createHmac("sha256", webhookSecret).update(rawBody).digest("hex")
  const given = Buffer.from(signature)
  const wanted = Buffer.from(expected)
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

export type ParsedGatewayPayment = {
  invoiceId: string
  providerPaymentId: string
  /** Razorpay payment-link id (plink_…), when the payload carries it. */
  providerLinkId: string
  amountPaise: number
  method: string
  paidAt: string
}

function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null
}

function entityOf(payload: Record<string, unknown>, key: string): Record<string, unknown> | null {
  const wrapper = recordOf(payload[key])
  return wrapper ? recordOf(wrapper.entity) : null
}

/**
 * Extract the invoice payment from a `payment_link.paid` payload:
 * the payment entity carries id/amount/method/created_at, the link entity
 * carries our notes (invoice_id is authoritative; the reference_id
 * `zus-{invoiceId}` minted at link creation is the fallback).
 */
export function parseRazorpayPaymentLinkPaid(payload: unknown): ParsedGatewayPayment | null {
  const root = recordOf(payload)
  if (!root) return null
  const body = recordOf(root.payload) ?? {}
  const payment = entityOf(body, "payment")
  const link = entityOf(body, "payment_link")
  if (!payment || !link) return null

  const notes = recordOf(link.notes) ?? {}
  const invoiceId = typeof notes.invoice_id === "string" && notes.invoice_id
    ? notes.invoice_id
    : typeof link.reference_id === "string" && link.reference_id.startsWith("zus-")
      ? link.reference_id.slice(4).split("-")[0]
      : ""
  const providerPaymentId = typeof payment.id === "string" ? payment.id : ""
  if (!invoiceId || !providerPaymentId) return null

  const amountPaise = typeof payment.amount === "number" && payment.amount > 0
    ? payment.amount
    : typeof link.amount_paid === "number" ? link.amount_paid : 0
  if (!amountPaise) return null

  const createdAt = typeof payment.created_at === "number" && payment.created_at > 0
    ? new Date(payment.created_at * 1000).toISOString()
    : new Date().toISOString()

  return {
    invoiceId,
    providerPaymentId,
    providerLinkId: typeof link.id === "string" ? link.id : "",
    amountPaise,
    method: typeof payment.method === "string" ? payment.method : "other",
    paidAt: createdAt,
  }
}

export function mapGatewayMethod(method: string): "bank_transfer" | "upi" | "cash" | "cheque" | "card" | "other" {
  switch (method) {
    case "upi": return "upi"
    case "card": return "card"
    case "netbanking": return "bank_transfer"
    default: return "other"
  }
}
