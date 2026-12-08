import "server-only"

import type { GatewayProviderId, PublicPaymentProvider } from "./types"

/**
 * Gateway credentials come from the deployment environment, never per-workspace
 * settings: the operator's own Razorpay/Easebuzz accounts are not connected yet
 * (KYC pending), so every gateway reports `configured: false` and the UI keeps
 * the buttons inert until keys exist. See docs/PAYMENTS.md.
 */

export type PaymentsConfig = {
  razorpay: { configured: boolean; keyId?: string; keySecret?: string }
  easebuzz: { configured: boolean; merchantKey?: string; salt?: string; testMode: boolean }
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

export function readPaymentsConfig(env: Record<string, string | undefined> = process.env): PaymentsConfig {
  const razorpayKeyId = clean(env.RAZORPAY_KEY_ID)
  const razorpayKeySecret = clean(env.RAZORPAY_KEY_SECRET)
  const easebuzzKey = clean(env.EASEBUZZ_MERCHANT_KEY)
  const easebuzzSalt = clean(env.EASEBUZZ_SALT)
  return {
    razorpay: {
      configured: Boolean(razorpayKeyId && razorpayKeySecret),
      keyId: razorpayKeyId,
      keySecret: razorpayKeySecret,
    },
    easebuzz: {
      configured: Boolean(easebuzzKey && easebuzzSalt),
      merchantKey: easebuzzKey,
      salt: easebuzzSalt,
      testMode: clean(env.EASEBUZZ_ENV)?.toLowerCase() !== "production",
    },
  }
}

export function isGatewayConfigured(config: PaymentsConfig, provider: GatewayProviderId): boolean {
  return provider === "razorpay" ? config.razorpay.configured : config.easebuzz.configured
}

/** Shape safe to send to the browser: provider names and on/off only, never credentials. */
export function publicPaymentProviders(config: PaymentsConfig): PublicPaymentProvider[] {
  return [
    { id: "upi", name: "UPI", configured: true },
    { id: "razorpay", name: "Razorpay", configured: config.razorpay.configured },
    { id: "easebuzz", name: "Easebuzz", configured: config.easebuzz.configured },
  ]
}
