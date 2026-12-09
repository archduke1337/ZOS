export type GatewayProviderId = "razorpay"
export type PaymentProviderId = GatewayProviderId

export type PaymentLinkRequest = {
  invoiceId: string
  invoiceNumber: string
  /** Remaining balance in rupees, must be > 0. */
  amount: number
  customerName?: string
  customerEmail?: string
  customerPhone?: string
  /** Ask Razorpay to SMS/email the link to the customer automatically. */
  notifyCustomer?: boolean
  /** ISO expiry for the link; defaults to 48h when omitted. */
  expiresAt?: string
}

export type CreatedPaymentLink = { provider: "razorpay"; url: string; referenceId: string; expiresAt: string | null }

export type PublicPaymentProvider = {
  id: PaymentProviderId
  name: string
  configured: boolean
}
