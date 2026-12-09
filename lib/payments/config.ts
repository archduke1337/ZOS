import "server-only"

import type { PublicPaymentProvider } from "./types"

/**
 * Razorpay credentials come from the deployment environment. Until the keys
 * exist the gateway reports `configured: false` and the UI keeps its button
 * inert. See docs/PAYMENTS.md.
 */

export type PaymentsConfig = {
  razorpay: { configured: boolean; keyId?: string; keySecret?: string }
}

function clean(value: string | undefined): string | undefined {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

export function readPaymentsConfig(env: Record<string, string | undefined> = process.env): PaymentsConfig {
  const razorpayKeyId = clean(env.RAZORPAY_KEY_ID)
  const razorpayKeySecret = clean(env.RAZORPAY_KEY_SECRET)
  return {
    razorpay: {
      configured: Boolean(razorpayKeyId && razorpayKeySecret),
      keyId: razorpayKeyId,
      keySecret: razorpayKeySecret,
    },
  }
}

/** Shape safe to send to the browser: provider names and on/off only, never credentials. */
export function publicPaymentProviders(config: PaymentsConfig): PublicPaymentProvider[] {
  return [
    { id: "upi", name: "UPI", configured: true },
    { id: "razorpay", name: "Razorpay", configured: config.razorpay.configured },
  ]
}
