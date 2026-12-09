import "server-only"

import { AppError } from "@/lib/errors"
import { readPaymentsConfig } from "./config"
import { cancelRazorpayPaymentLink, createRazorpayPaymentLink, createRazorpayRefund, notifyRazorpayPaymentLink, type PaymentLinkNotificationMedium } from "./razorpay"
import type { CreatedPaymentLink, PaymentLinkRequest } from "./types"

/**
 * Single entry point for gateway links. Until the Razorpay keys land in the
 * environment this throws instead of half-working.
 */
export async function createPaymentLink(
  request: PaymentLinkRequest,
  callbackUrl: string,
): Promise<CreatedPaymentLink> {
  if (!Number.isFinite(request.amount) || request.amount <= 0) {
    throw new AppError("invalid", "There is no balance left to pay on this invoice.")
  }
  // Razorpay's per-currency minimum for INR is 100 paise.
  if (request.amount < 1) {
    throw new AppError("invalid", "Online payments need an amount of at least ₹1.")
  }
  const config = readPaymentsConfig()
  if (!config.razorpay.configured) {
    throw new AppError("unavailable", "Razorpay is not connected yet. Online payments open once the provider account is set up.")
  }
  return createRazorpayPaymentLink(request, callbackUrl, config)
}

/** Best-effort cancel of a superseded link; never throws. */
export async function cancelPaymentLink(referenceId: string): Promise<boolean> {
  const config = readPaymentsConfig()
  if (!config.razorpay.configured) return false
  return cancelRazorpayPaymentLink(referenceId, config)
}

/** Ask Razorpay to (re)send the link notification via sms/email. */
export async function notifyPaymentLink(referenceId: string, medium: PaymentLinkNotificationMedium): Promise<boolean> {
  const config = readPaymentsConfig()
  if (!config.razorpay.configured) return false
  return notifyRazorpayPaymentLink(referenceId, medium, config)
}

/**
 * Initiate a Razorpay refund for a captured payment (full amount when
 * `amountPaise` is omitted). Unlike link cancel/notify this is NOT
 * best-effort: the caller books a ledger reversal only after this succeeds,
 * so an unconfigured provider must throw instead of pretending to refund.
 */
export async function initiateGatewayRefund(paymentId: string, amountPaise?: number): Promise<{ id: string; amount: number; status: string }> {
  const config = readPaymentsConfig()
  if (!config.razorpay.configured) {
    throw new AppError("unavailable", "Razorpay is not configured yet.")
  }
  return createRazorpayRefund(paymentId, amountPaise, config)
}
