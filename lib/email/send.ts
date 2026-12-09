import "server-only"

import { appwriteEmailConfigured, sendAppwriteEmail, type EmailResult } from "./appwrite"
import { resendConfigured, sendResendEmail } from "./resend"

/**
 * Single entry point for transactional email: Appwrite Messaging first
 * (provider credentials live in the Appwrite Console), direct Resend API
 * as fallback when Appwrite has no provider or its delivery fails.
 * Either path failing still returns `sent: false` with a plain reason so
 * callers can show the invite link instead of losing it.
 */
export function emailConfigured(): boolean {
  return appwriteEmailConfigured() || resendConfigured()
}

export async function sendEmail(input: { to: string; subject: string; html: string; text: string; replyTo?: string }): Promise<EmailResult> {
  const primary = await sendAppwriteEmail(input)
  if (primary.sent) return primary
  if (!resendConfigured()) return primary
  const fallback = await sendResendEmail(input)
  if (fallback.sent) return fallback
  console.error("[email] both Appwrite Messaging and Resend failed; primary:", primary.reason, "| fallback:", fallback.reason)
  return fallback
}
