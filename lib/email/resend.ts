import "server-only"

/**
 * Resend over plain fetch.
 *
 * Unconfigured is a supported state: every caller keeps working and falls back
 * to showing the link, so a workspace can ship before the mail account exists.
 */

export type EmailResult = { sent: true } | { sent: false; reason: string }

const ENDPOINT = "https://api.resend.com/emails"

export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM)
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM

  if (!apiKey || !from) return { sent: false, reason: "Email is not configured." }

  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        ...(input.replyTo ? { reply_to: input.replyTo } : {}),
      }),
      signal: AbortSignal.timeout(8000),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => "")
      console.error("[email] resend rejected the message", response.status, detail.slice(0, 300))
      return { sent: false, reason: response.status === 401 || response.status === 403 ? "The email provider rejected the API key." : "The email provider could not send the message." }
    }
    return { sent: true }
  } catch (error) {
    console.error("[email] resend request failed", error)
    return { sent: false, reason: "The email provider could not be reached." }
  }
}
