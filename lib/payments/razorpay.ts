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

export function buildRazorpayPayload(request: PaymentLinkRequest, callbackUrl: string) {
  const customer: Record<string, string> = {}
  if (request.customerName?.trim()) customer.name = request.customerName.trim()
  if (request.customerEmail?.trim()) customer.email = request.customerEmail.trim()
  if (request.customerPhone?.trim()) customer.contact = request.customerPhone.trim()

  return {
    amount: toCents(request.amount),
    currency: "INR",
    accept_partial: false,
    reference_id: razorpayReferenceId(request.invoiceId),
    description: `Payment for invoice ${request.invoiceNumber}`,
    ...(Object.keys(customer).length > 0 ? { customer } : {}),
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

  const response = await fetch("https://api.razorpay.com/v1/payment_links/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
    },
    body: JSON.stringify(buildRazorpayPayload(request, callbackUrl)),
  })

  if (!response.ok) {
    console.error("[payments] razorpay link creation failed", { status: response.status, invoiceId: request.invoiceId })
    throw new AppError("unavailable", "The payment provider could not create a payment link. Please try again.")
  }

  const data = (await response.json()) as { id?: unknown; short_url?: unknown }
  if (typeof data.short_url !== "string" || !data.short_url) {
    console.error("[payments] razorpay response missing short_url", { invoiceId: request.invoiceId })
    throw new AppError("unavailable", "The payment provider returned an unexpected response.")
  }
  return { provider: "razorpay", url: data.short_url, referenceId: typeof data.id === "string" ? data.id : "" }
}
