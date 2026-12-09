import "server-only"

import { randomUUID } from "node:crypto"

/**
 * Transactional email via Appwrite Messaging (REST).
 *
 * Delivery needs an email provider connected in the Appwrite Console
 * (Messaging → Providers: Resend, SMTP, SendGrid, Mailgun, SES or Bird) —
 * credentials live there, not in this app's env. This is the primary path;
 * `lib/email/send.ts` falls back to the direct Resend API when this returns
 * `sent: false`, and callers show the invite link if both fail.
 */

export type EmailResult = { sent: true } | { sent: false; reason: string }

type Connection = { endpoint: string; projectId: string; apiKey: string }

function connection(): Connection | null {
  const endpoint = (process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || process.env.APPWRITE_ENDPOINT || "").replace(/\/$/, "")
  const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT || process.env.APPWRITE_PROJECT_ID || ""
  const apiKey = process.env.APPWRITE_API_KEY || ""
  return endpoint && projectId && apiKey ? { endpoint, projectId, apiKey } : null
}

export function appwriteEmailConfigured(): boolean {
  return Boolean(connection())
}

async function appwriteFetch(conn: Connection, path: string, init?: RequestInit): Promise<Response> {
  return fetch(`${conn.endpoint}${path}`, {
    ...init,
    headers: {
      "X-Appwrite-Project": conn.projectId,
      "X-Appwrite-Key": conn.apiKey,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    signal: AbortSignal.timeout(8000),
  })
}

function rejectionReason(status: number): EmailResult {
  return {
    sent: false,
    reason: status === 401 || status === 403
      ? "The Appwrite API key was rejected (check its messaging scopes)."
      : "The email provider could not send the message.",
  }
}

export async function sendAppwriteEmail(input: { to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<EmailResult> {
  const conn = connection()
  if (!conn) return { sent: false, reason: "Email is not configured." }

  try {
    const providersRes = await appwriteFetch(conn, "/messaging/providers")
    if (!providersRes.ok) return rejectionReason(providersRes.status)
    const providers = (await providersRes.json().catch(() => ({}))) as { providers?: { type?: string; enabled?: boolean }[] }
    const hasProvider = (providers.providers || []).some(provider => provider.type === "email" && provider.enabled)
    if (!hasProvider) {
      return { sent: false, reason: "No email provider is configured in Appwrite (Messaging → Providers)." }
    }

    const messageId = `mail-${randomUUID().replace(/-/g, "").slice(0, 24)}`
    const response = await appwriteFetch(conn, "/messaging/messages/email", {
      method: "POST",
      body: JSON.stringify({
        messageId,
        subject: input.subject,
        content: input.html,
        emails: [input.to],
        html: true,
        draft: false,
        ...(input.replyTo ? { replyToEmail: input.replyTo } : {}),
      }),
    })
    if (!response.ok) {
      console.error("[email] Appwrite Messaging rejected the message", response.status, (await response.text().catch(() => "")).slice(0, 300))
      return rejectionReason(response.status)
    }

    // Appwrite accepts the message before the provider tries to deliver it,
    // so a 201 alone proved nothing: an unverified sender domain fails
    // asynchronously ~0.5s later while the invite UI claims "emailed".
    // Poll briefly and report truthfully: only a confirmed sent/delivered
    // status counts as sent. Unconfirmed (still processing, or the status
    // read itself failed) returns sent:false so the caller falls back and
    // the UI shows the link for manual sharing instead of false success.
    // A fallback resend may duplicate the same invite link — harmless
    // compared with an invite that silently never arrives.
    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
    let confirmed = false
    for (let attempt = 0; attempt < 3; attempt++) {
      await delay(600)
      const statusRes = await appwriteFetch(conn, `/messaging/messages/${messageId}`).catch(() => null)
      if (!statusRes?.ok) break
      const status = (await statusRes.json().catch(() => ({}))) as { status?: unknown; deliveryErrors?: unknown }
      if (status.status === "failed") {
        const firstError = Array.isArray(status.deliveryErrors) ? String(status.deliveryErrors[0] ?? "") : ""
        console.error("[email] provider delivery failed", firstError.slice(0, 300))
        return { sent: false, reason: "The email provider rejected the message. Check the sender domain is verified in the provider dashboard." }
      }
      if (status.status === "sent" || status.status === "delivered") {
        confirmed = true
        break
      }
    }
    if (!confirmed) {
      console.error("[email] Appwrite Messaging did not confirm delivery in time")
      return { sent: false, reason: "The email provider has not confirmed delivery yet. Share the invitation link manually." }
    }
    return { sent: true }
  } catch (error) {
    console.error("[email] Appwrite Messaging request failed", error)
    return { sent: false, reason: "The email provider could not be reached." }
  }
}
