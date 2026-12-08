export type GatewayProviderId = "razorpay" | "easebuzz"
export type PaymentProviderId = GatewayProviderId | "upi"

export type PaymentLinkRequest = {
  invoiceId: string
  invoiceNumber: string
  /** Remaining balance in rupees, must be > 0. */
  amount: number
  customerName?: string
  customerEmail?: string
  customerPhone?: string
}

export type CreatedPaymentLink =
  | { provider: "razorpay"; url: string; referenceId: string }
  | { provider: "easebuzz"; url: string; fields: Record<string, string> }
  | { provider: "upi"; url: string }

export type PublicPaymentProvider = {
  id: PaymentProviderId
  name: string
  configured: boolean
}

export const GATEWAY_PROVIDERS: { id: GatewayProviderId; name: string }[] = [
  { id: "razorpay", name: "Razorpay" },
  { id: "easebuzz", name: "Easebuzz" },
]
