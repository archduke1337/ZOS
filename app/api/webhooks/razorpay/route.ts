import { verifyRazorpaySignature, parseRazorpayPaymentLinkPaid } from "@/lib/payments/webhook"
import { recordGatewayPayment } from "@/lib/payments/record"

/**
 * Razorpay webhook receiver — the one sanctioned API route (see AGENTS.md):
 * gateway webhooks cannot be server actions. The HMAC signature over the raw
 * body is the only authentication; nothing here trusts browser callbacks.
 * Configure the dashboard webhook URL to https://<workspace-domain>/api/webhooks/razorpay
 * with the `payment_link.paid` event (see docs/PAYMENTS.md).
 */
export async function POST(request: Request) {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!webhookSecret) {
    return Response.json({ error: "Webhook is not configured." }, { status: 503 })
  }

  const rawBody = await request.text()
  const signature = request.headers.get("x-razorpay-signature") ?? ""
  if (!verifyRazorpaySignature(rawBody, signature, webhookSecret)) {
    return new Response("Invalid signature", { status: 401 })
  }

  let payload: unknown
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return Response.json({ error: "Malformed payload." }, { status: 400 })
  }

  const event = (payload as { event?: unknown })?.event
  if (event !== "payment_link.paid") {
    return Response.json({ received: true, ignored: typeof event === "string" ? event : "unknown" })
  }

  const parsed = parseRazorpayPaymentLinkPaid(payload)
  if (!parsed) {
    console.error("[payments] razorpay webhook payload could not be parsed", { event })
    return Response.json({ received: true, ignored: "unparseable" })
  }

  try {
    const result = await recordGatewayPayment(parsed)
    if (!result.recorded) {
      console.info("[payments] razorpay webhook not recorded", { invoiceId: parsed.invoiceId, reason: result.reason })
    }
    return Response.json({ received: true, ...result })
  } catch (error) {
    // 500 makes Razorpay retry with backoff; transient DB failures recover,
    // and recording is idempotent by provider payment id when it does.
    console.error("[payments] razorpay webhook processing failed", error)
    return Response.json({ error: "Processing failed." }, { status: 500 })
  }
}
