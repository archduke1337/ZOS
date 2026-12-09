import "server-only"

import { createHash } from "node:crypto"
export function validInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
}

export function hashInvite(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

/** Staff invites go only to company mailboxes (this workspace: @zocav.tech). */
export function isAllowedStaffEmail(email: unknown, domain: string): boolean {
  const normalized = domain.trim().toLowerCase().replace(/^@/, "")
  if (!normalized) return true
  return typeof email === "string" && email.trim().toLowerCase().endsWith(`@${normalized}`)
}

export function invitationMatches(invite: { email?: unknown; expiresAt?: unknown }, email: string, now = Date.now()) {
  return invite.email === email.trim().toLowerCase()
    && typeof invite.expiresAt === "string"
    && Date.parse(invite.expiresAt) > now
}

export type InvitationState = "valid" | "unavailable" | "email_mismatch"

/**
 * Display state for the /invite page. Acceptance stays email-bound in
 * `acceptWorkspaceInvite`; this only decides which message to render, and
 * the token itself is the credential, so revealing expiry/mismatch to its
 * holder leaks nothing.
 */
export function invitationState(invite: { email?: unknown; expiresAt?: unknown } | null, email: string | null, now = Date.now()): InvitationState {
  if (!invite || typeof invite.expiresAt !== "string" || Date.parse(invite.expiresAt) <= now) return "unavailable"
  if (!email) return "valid"
  return invite.email === email.trim().toLowerCase() ? "valid" : "email_mismatch"
}
