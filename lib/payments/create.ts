import "server-only"

import { AppError } from "@/lib/errors"
import { isGatewayConfigured, readPaymentsConfig } from "./config"
import { createRazorpayPaymentLink } from "./razorpay"
import { createEasebuzzPayment } from "./easebuzz"
import { GATEWAY_PROVIDERS, type CreatedPaymentLink, type GatewayProviderId, type PaymentLinkRequest } from "./types"

/**
 * Single entry point for gateway links. Until the operator's Razorpay and
 * Easebuzz accounts pass KYC and their keys land in the environment, every
 * gateway reports unconfigured and this throws instead of half-working.
 */
export async function createPaymentLink(
  provider: GatewayProviderId,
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
  if (!isGatewayConfigured(config, provider)) {
    const name = GATEWAY_PROVIDERS.find(entry => entry.id === provider)?.name ?? "Payments"
    throw new AppError("unavailable", `${name} is not connected yet. Online payments open once the provider account is set up.`)
  }
  return provider === "razorpay"
    ? createRazorpayPaymentLink(request, callbackUrl, config)
    : createEasebuzzPayment(request, { surl: callbackUrl, furl: callbackUrl }, config)
}
