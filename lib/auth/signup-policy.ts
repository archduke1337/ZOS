import "server-only"

import { timingSafeEqual } from "node:crypto"

/**
 * Sign-up policy.
 *
 * Mode is controlled by `SIGNUP_MODE`:
 * - `invite` (default, fail closed): requires `SIGNUP_INVITE_CODE`.
 * - `open`: public account creation. An administrator must grant workspace access.
 * - `closed`: no new accounts; administrators provision users out of band.
 *
 * When invite mode is active but no code is configured, sign-up is refused
 * rather than silently allowing anyone through.
 */

export type SignupMode = "open" | "invite" | "closed"

export function getSignupMode(): SignupMode {
  const raw = (process.env.SIGNUP_MODE ?? "invite").trim().toLowerCase()
  if (raw === "open" || raw === "closed") return raw
  return "invite"
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

/**
 * Whether an uninvited visitor can create an account right now.
 *
 * `open` always can. `invite` only when an invite code is configured; without
 * one the form can never succeed, so the sign-up screen explains that instead
 * of collecting details that will be rejected. `closed` never can. Invited
 * visitors are unaffected: a valid workspace invitation does not need the code.
 */
export function selfServeSignupAvailable(): boolean {
  const mode = getSignupMode()
  if (mode === "open") return true
  if (mode === "closed") return false
  return Boolean((process.env.SIGNUP_INVITE_CODE ?? "").trim())
}

export type SignupDecision = { allowed: true } | { allowed: false; error: string }

export function verifySignupAllowed(inviteCode: string | null | undefined): SignupDecision {
  const mode = getSignupMode()
  if (mode === "open") return { allowed: true }
  if (mode === "closed") {
    return {
      allowed: false,
      error: "Account creation is disabled. Contact your administrator for an account.",
    }
  }

  const expected = process.env.SIGNUP_INVITE_CODE ?? ""
  if (!expected) {
    return {
      allowed: false,
      error: "Sign-up is not configured yet. Contact your administrator for an account.",
    }
  }

  const provided = (inviteCode ?? "").trim()
  if (!provided || !safeEqual(provided, expected)) {
    return { allowed: false, error: "That invite code is not valid." }
  }

  return { allowed: true }
}
