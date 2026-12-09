"use server"

import { logActionEvent } from "@/lib/action-events"
import { ID } from "node-appwrite"
import {
  createAdminClient,
  createPublicClient,
  createSessionClient,
  setSessionCookie,
  deleteSessionCookie,
  getLoggedInUser,
  siteOrigin,
} from "./server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { rateLimitClientKey, rateLimitExceeded } from "@/lib/auth/rate-limit"
import { currentSlot, workspaceDatabaseId } from "@/lib/workspaces/current"
import { findInvitation } from "@/lib/workspaces/invite-store"
import { getSignupMode, verifySignupAllowed } from "@/lib/auth/signup-policy"
import { getSessionRoleName } from "@/lib/auth/guards"
import { firstIssue, loginSchema, nameSchema, signupSchema, emailSchema, passwordSchema } from "@/lib/validations"

export interface AuthResult {
  success: boolean
  error?: string
}



// ============================================================================
// SIGN UP
// ============================================================================

export async function signUp(formData: FormData): Promise<AuthResult> {
  const email = (formData.get("email") as string | null) ?? ""
  const password = (formData.get("password") as string | null) ?? ""
  const name = (formData.get("name") as string | null) ?? ""
  // Static self-serve code (SIGNUP_INVITE_CODE) — distinct from the per-email workspace invitation token below.
  const inviteCode = (formData.get("inviteCode") as string | null) ?? undefined

  const parsed = signupSchema.safeParse({ name, email, password, inviteCode })
  if (!parsed.success) {
    return { success: false, error: firstIssue(parsed.error) }
  }

  const requestHeaders = await headers()
  if (
    rateLimitExceeded(`signup:${parsed.data.email}`, 5, 60 * 60_000)
    || rateLimitExceeded(`signup-ip:${rateLimitClientKey(requestHeaders)}`, 20, 60 * 60_000)
  ) {
    return { success: false, error: "Too many sign-up attempts. Please wait a while and try again." }
  }

  const signupDecision = verifySignupAllowed(inviteCode)
  const workspaceInvite = formData.get("workspaceInvite")
  try {
    if (!signupDecision.allowed && (getSignupMode() === "closed" || !(await findInvitation(workspaceInvite, parsed.data.email)))) {
      return { success: false, error: workspaceInvite ? "Use the email address on a valid invitation." : signupDecision.error }
    }
    if (await currentSlot()) await workspaceDatabaseId()
    const { account } = await createAdminClient()

    await account.create({ userId: ID.unique(), email: parsed.data.email, password: parsed.data.password, name: parsed.data.name })
    const session = await account.createEmailPasswordSession({ email: parsed.data.email, password: parsed.data.password })
    await setSessionCookie(session.secret)

    // Best-effort verification mail: accounts stay usable, but grants made
    // purely by email can require verification (REQUIRE_VERIFIED_EMAILS=1).
    try {
      const { account: sessionAccount } = await createSessionClient()
      await sessionAccount.createVerification({ url: `${await siteOrigin()}/verify-email` })
    } catch (error) {
      console.error("[auth] verification email could not be sent", error)
    }

    return { success: true }
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      return { success: false, error: workspaceInvite ? "An account with this email already exists. Sign in to accept your invitation." : "An account with this email already exists" }
    }
    console.error("[auth] sign-up failed", error)
    return { success: false, error: "We could not create your account. Please try again." }
  }
}

// ============================================================================
// SIGN IN
// ============================================================================

export async function signIn(formData: FormData): Promise<AuthResult> {
  const startedAt = performance.now()
  const email = (formData.get("email") as string | null) ?? ""
  const password = (formData.get("password") as string | null) ?? ""

  const parsed = loginSchema.safeParse({ email, password })
  if (!parsed.success) {
    logActionEvent("sign_in", startedAt, "invalid")
    return { success: false, error: firstIssue(parsed.error) }
  }

  const requestHeaders = await headers()
  if (
    rateLimitExceeded(`signin:${parsed.data.email}`, 10, 15 * 60_000)
    || rateLimitExceeded(`signin-ip:${rateLimitClientKey(requestHeaders)}`, 60, 15 * 60_000)
  ) {
    return { success: false, error: "Too many sign-in attempts. Please wait a few minutes and try again." }
  }

  try {
    await deleteSessionCookie()

    if (await currentSlot()) await workspaceDatabaseId()
    const { account } = await createAdminClient()
    const session = await account.createEmailPasswordSession({ email: parsed.data.email, password: parsed.data.password })
    await setSessionCookie(session.secret)

    logActionEvent("sign_in", startedAt, "success")
    return { success: true }
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 401) {
      logActionEvent("sign_in", startedAt, "unauthenticated")
      return { success: false, error: "Invalid email or password" }
    }
    logActionEvent("sign_in", startedAt, "unavailable")
    return { success: false, error: "Unable to sign in right now. Please try again." }
  }
}

// ============================================================================
// SIGN OUT
// ============================================================================

export async function signOut(): Promise<void> {
  try {
    const { account } = await createSessionClient()
    await account.deleteSession({ sessionId: "current" })
  } catch {
    // Session might already be invalid
  }
  await deleteSessionCookie()
  redirect("/login")
}

// ============================================================================
// CURRENT USER (with role)
// ============================================================================


/** Wrapper used by AuthProvider – returns raw Appwrite user for client-side context */
export async function getCurrentUserAction(): Promise<{
  success: boolean
  user: { $id: string; name: string; email: string; role: string | null; mustChangePassword: boolean } | null
}> {
  try {
    const user = await getLoggedInUser()
    if (!user) return { success: false, user: null }
    const role = await getSessionRoleName()
    return { success: true, user: { $id: user.$id, name: user.name, email: user.email, role, mustChangePassword: user.prefs?.mustChangePassword === true } }
  } catch {
    return { success: false, user: null }
  }
}

// ============================================================================
// PASSWORD RECOVERY
// ============================================================================

/**
 * Send a recovery link.
 *
 * Always reports success unless the deployment itself cannot send mail, so the
 * form cannot be used to discover which addresses have accounts.
 */
export async function requestPasswordReset(formData: FormData): Promise<AuthResult> {
  const parsed = emailSchema.safeParse(formData.get("email"))
  if (!parsed.success) return { success: false, error: firstIssue(parsed.error) }

  // Throttle silently: reporting the limit would confirm the address exists.
  if (rateLimitExceeded(`reset:${parsed.data}`, 3, 60 * 60_000)) {
    return { success: true }
  }

  try {
    const { account } = await createPublicClient()
    await account.createRecovery({ email: parsed.data, url: `${await siteOrigin()}/reset-password` })
    return { success: true }
  } catch (error: unknown) {
    const code = (error as { code?: number }).code
    // Unknown address: report success so the form reveals nothing.
    if (code === 404) return { success: true }
    if (code === 501 || code === 502) {
      console.error("[auth] recovery email is not configured", error)
      return { success: false, error: "This workspace cannot send email yet. Ask your administrator to reset your password." }
    }
    console.error("[auth] recovery request failed", error)
    return { success: false, error: "We could not send the reset link. Please try again." }
  }
}

/** Complete a recovery: Appwrite appends userId and secret to the emailed link. */
export async function confirmPasswordReset(formData: FormData): Promise<AuthResult> {
  const startedAt = performance.now()
  const userId = formData.get("userId")
  const secret = formData.get("secret")
  const password = passwordSchema.safeParse(formData.get("password"))
  const confirmation = formData.get("confirmPassword")

  if (typeof userId !== "string" || !userId || typeof secret !== "string" || !secret) {
    return { success: false, error: "That reset link is incomplete. Request a new one." }
  }
  if (!password.success) return { success: false, error: firstIssue(password.error) }
  if (password.data !== confirmation) return { success: false, error: "Both passwords must match." }

  try {
    const { account } = await createPublicClient()
    await account.updateRecovery({ userId, secret, password: password.data })
    // A completed reset must end every session the old password opened. If
    // revocation fails, say so honestly instead of reporting full success
    // while a stolen session may still be alive.
    let sessionsRevoked = true
    try {
      const { users } = await createAdminClient()
      await users.deleteSessions(userId)
    } catch (revokeError) {
      sessionsRevoked = false
      console.error("[auth] session revocation after password reset failed", revokeError)
    }
    logActionEvent("password_reset", startedAt, "success")
    if (!sessionsRevoked) {
      return { success: false, error: "Your password was changed, but we could not sign out your other sessions. Please sign in again with your new password." }
    }
    return { success: true }
  } catch (error: unknown) {
    const code = (error as { code?: number }).code
    if (code === 401 || code === 400) {
      return { success: false, error: "That reset link has expired or was already used. Request a new one." }
    }
    console.error("[auth] password reset failed", error)
    return { success: false, error: "We could not reset your password. Please try again." }
  }
}

/** Complete the email-verification link Appwrite sends after sign-up. */
export async function verifyEmail(userId: string, secret: string): Promise<AuthResult> {
  if (typeof userId !== "string" || !userId || typeof secret !== "string" || !secret) {
    return { success: false, error: "That verification link is incomplete. Sign in and request a new one from your profile." }
  }
  try {
    const { account } = await createSessionClient()
    await account.updateVerification({ userId, secret })
    return { success: true }
  } catch (error) {
    console.error("[auth] email verification failed", error)
    return { success: false, error: "That verification link has expired or was already used. Sign in and request a new one." }
  }
}

// ============================================================================
// PROFILE MANAGEMENT
// ============================================================================

export async function updateProfile(formData: FormData): Promise<AuthResult> {
  const parsed = nameSchema.safeParse(formData.get("name"))
  if (!parsed.success) {
    return { success: false, error: firstIssue(parsed.error) }
  }
  const name = parsed.data

  try {
    const user = await getLoggedInUser()
    if (!user) {
      return { success: false, error: "User not authenticated" }
    }

    const { account } = await createSessionClient()
    await account.updateName({ name })


    revalidatePath("/profile")
    revalidatePath("/portal/account")
    revalidatePath("/team")
    return { success: true }
  } catch (error: unknown) {
    console.error("[auth] profile update failed", error)
    return { success: false, error: "Unable to update your profile. Please try again." }
  }
}

export async function updatePassword(formData: FormData): Promise<AuthResult> {
  const currentPassword = formData.get("currentPassword")
  const parsedNew = passwordSchema.safeParse(formData.get("newPassword"))

  if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 256) {
    return { success: false, error: "Current password is required" }
  }
  if (!parsedNew.success) {
    return { success: false, error: firstIssue(parsedNew.error) }
  }

  try {
    const { account } = await createSessionClient()
    await account.updatePassword({ password: parsedNew.data, oldPassword: currentPassword })
    // Keep this session, sign out everywhere else the old password was used.
    try {
      await account.deleteSessions({ current: false })
    } catch (revokeError) {
      console.error("[auth] session revocation after password change failed", revokeError)
    }
    try {
      const me = await account.get()
      await account.updatePrefs({ ...(me.prefs ?? {}), mustChangePassword: false })
    } catch (prefError) {
      console.error("[auth] clearing mustChangePassword pref failed", prefError)
    }
    return { success: true }
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 401) {
      return { success: false, error: "Current password is incorrect" }
    }
    console.error("[auth] password update failed", error)
    return { success: false, error: "Unable to update your password. Please try again." }
  }
}
