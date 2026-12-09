import "server-only"

import { AppError } from "@/lib/errors"
import { toCents } from "@/lib/finance/invoice-state"
import type { PaymentsConfig } from "./config"
import type { CreatedPaymentLink, PaymentLinkRequest } from "./types"

/**
 * Razorpay caps reference_id at 40 characters and rejects duplicates, so a
 * second link for the same invoice needs a fresh suffix. The invoice id is
 * the first segment after the prefix (webhook fallback parsing relies on it).
 */
export function razorpayReferenceId(invoiceId: string, uniquePart: string = Math.random().toString(36).slice(2, 8)): string {
  return `zus-${invoiceId}-${uniquePart}`.slice(0, 40)
}

function normalizePhone(raw: string): string {
  const trimmed = raw.trim()
  const digits = trimmed.replace(/\D/g, "")
  if (/^\d{10}$/.test(digits)) return `+91${digits}`
  if (/^91\d{10}$/.test(digits)) return `+${digits}`
  return trimmed
}

export function buildRazorpayPayload(request: PaymentLinkRequest, callbackUrl: string) {
  const customer: Record<string, string> = {}
  if (request.customerName?.trim()) customer.name = request.customerName.trim()
  if (request.customerEmail?.trim()) customer.email = request.customerEmail.trim()
  if (request.customerPhone?.trim()) customer.contact = normalizePhone(request.customerPhone)

  const notifyCustomer = Boolean(request.notifyCustomer && (customer.contact || customer.email))
  const requestedExpiry = request.expiresAt ? Math.floor(new Date(request.expiresAt).getTime() / 1000) : Number.NaN
  return {
    amount: toCents(request.amount),
    currency: "INR",
    accept_partial: false,
    // Links expire in 48h by default so a stale forwarded link cannot collect
    // money long after the invoice was settled another way; callers may align
    // expiry to the invoice due date via `expiresAt`. The API field is
    // `expire_by` (verified live: unknown fields are silently ignored).
    expire_by: Number.isFinite(requestedExpiry) ? requestedExpiry : Math.floor(Date.now() / 1000) + 48 * 60 * 60,
    reference_id: razorpayReferenceId(request.invoiceId),
    description: `Payment for invoice ${request.invoiceNumber}`,
    ...(Object.keys(customer).length > 0 ? { customer } : {}),
    // Razorpay notifies the payer on the channels the account has enabled:
    // SMS + email always available, WhatsApp only when the merchant has
    // enabled it (the API silently echoes whatsapp:false otherwise — safe
    // to always request it when a phone number exists).
    ...(notifyCustomer
      ? {
          notify: {
            sms: Boolean(customer.contact),
            email: Boolean(customer.email),
            whatsapp: Boolean(customer.contact),
          },
          // Razorpay nudges unpaid payers on its reminder schedule
          // (dashboard settings govern cadence; per-link opt-out exists).
          reminder_enable: true,
        }
      : {}),
    notes: {
      invoice_number: request.invoiceNumber.slice(0, 256),
      invoice_id: request.invoiceId.slice(0, 256),
    },
    callback_url: callbackUrl,
    callback_method: "get",
  }
}

export async function createRazorpayPaymentLink(
  request: PaymentLinkRequest,
  callbackUrl: string,
  config: PaymentsConfig,
): Promise<Extract<CreatedPaymentLink, { provider: "razorpay" }>> {
  const { keyId, keySecret } = config.razorpay
  if (!config.razorpay.configured || !keyId || !keySecret) {
    throw new AppError("unavailable", "Razorpay is not configured yet.")
  }

  const payload = buildRazorpayPayload(request, callbackUrl)
  const response = await fetch("https://api.razorpay.com/v1/payment_links/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10_000),
  })

  if (!response.ok) {
    console.error("[payments] razorpay link creation failed", { status: response.status, invoiceId: request.invoiceId })
    throw new AppError("unavailable", "The payment provider could not create a payment link. Please try again.")
  }

  const data = (await response.json()) as { id?: unknown; short_url?: unknown }
  if (typeof data.short_url !== "string" || !data.short_url.startsWith("https://")) {
    console.error("[payments] razorpay response missing https short_url", { invoiceId: request.invoiceId })
    throw new AppError("unavailable", "The payment provider returned an unexpected response.")
  }
  return { provider: "razorpay", url: data.short_url, referenceId: typeof data.id === "string" ? data.id : "", expiresAt: new Date(payload.expire_by * 1000).toISOString() }
}

export type PaymentLinkNotificationMedium = "sms" | "email"

/**
 * Ask Razorpay to (re)send the link notification on one medium.
 * POST /v1/payment_links/:id/notify_by/:medium — sms/email only per docs.
 */
export async function notifyRazorpayPaymentLink(
  referenceId: string,
  medium: PaymentLinkNotificationMedium,
  config: PaymentsConfig,
): Promise<boolean> {
  const { keyId, keySecret } = config.razorpay
  if (!config.razorpay.configured || !keyId || !keySecret || !/^plink_[A-Za-z0-9]+$/.test(referenceId)) return false
  try {
    const response = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(referenceId)}/notify_by/${medium}`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      console.error("[payments] razorpay notify failed", { status: response.status, medium, referenceId })
      return false
    }
    return true
  } catch (error) {
    console.error("[payments] razorpay notify errored", { medium, referenceId, error: error instanceof Error ? error.message : "unknown" })
    return false
  }
}

/**
 * Cancel a previously issued link so only the newest link per invoice can
 * collect. Best-effort by design: a failed cancel must not block creating the
 * replacement link (and Razorpay also expires links on its own schedule).
 */
export async function cancelRazorpayPaymentLink(referenceId: string, config: PaymentsConfig): Promise<boolean> {
  const { keyId, keySecret } = config.razorpay
  if (!config.razorpay.configured || !keyId || !keySecret || !/^plink_[A-Za-z0-9]+$/.test(referenceId)) return false
  try {
    const response = await fetch(`https://api.razorpay.com/v1/payment_links/${encodeURIComponent(referenceId)}/cancel`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) {
      console.error("[payments] razorpay link cancel failed", { status: response.status, referenceId })
      return false
    }
    return true
  } catch (error) {
    console.error("[payments] razorpay link cancel errored", { referenceId, error: error instanceof Error ? error.message : "unknown" })
    return false
  }
}
