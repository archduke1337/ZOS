import "server-only"

import { randomUUID } from "node:crypto"

/**
 * Transactional email via the Resend API (direct REST, no SDK dependency).
 * Docs: https://resend.com/docs/api-reference/emails/send-email
 *
 * Needs RESEND_API_KEY in the server env. The sender domain must be
 * verified in the Resend dashboard (Domains) — Resend rejects mail from
 * unverified domains with a 422. Without a key this returns `sent: false`
 * and callers fall back to showing the invite link, so a workspace ships
 * before mail is configured.
 */

export type EmailResult = { sent: true } | { sent: false; reason: string }

function apiKey(): string | undefined {
  const value = process.env.RESEND_API_KEY?.trim()
  return value ? value : undefined
}

function sender(): string {
  const raw = process.env.RESEND_FROM_EMAIL?.trim()
  if (raw) return raw.includes("<") ? raw : `Zocav <${raw}>`
  return "Zocav <no-reply@zocav.tech>"
}

export function resendConfigured(): boolean {
  return Boolean(apiKey())
}

function rejectionReason(status: number): EmailResult {
  return {
    sent: false,
    reason: status === 401 || status === 403
      ? "The Resend API key was rejected (check RESEND_API_KEY)."
      : status === 422
        ? "Resend rejected the email. Check the sender domain is verified in the Resend dashboard."
        : "The email provider could not send the message.",
  }
}

export async function sendResendEmail(input: { to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<EmailResult> {
  const key = apiKey()
  if (!key) return { sent: false, reason: "Email is not configured." }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
        // One unique key per send so a retry can never double-deliver.
        "Idempotency-Key": randomUUID(),
      },
      body: JSON.stringify({
        from: sender(),
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) {
      console.error("[email] Resend rejected the message", response.status, (await response.text().catch(() => "")).slice(0, 300))
      return rejectionReason(response.status)
    }
    return { sent: true }
  } catch (error) {
    console.error("[email] Resend request failed", error)
    return { sent: false, reason: "The email provider could not be reached." }
  }
}
