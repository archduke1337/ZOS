import "server-only"

import { createHash } from "node:crypto"
export function validInviteToken(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value)
}

export function hashInvite(token: string) {
  return createHash("sha256").update(token).digest("hex")
}

export function invitationMatches(invite: { email?: unknown; expiresAt?: unknown }, email: string, now = Date.now()) {
  return invite.email === email.trim().toLowerCase()
    && typeof invite.expiresAt === "string"
    && Date.parse(invite.expiresAt) > now
}
