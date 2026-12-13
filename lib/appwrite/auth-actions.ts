"use server"

import { logActionEvent } from "@/lib/action-events"
import { AuthenticationFactor, AuthenticatorType, ID, Query } from "node-appwrite"
import {
  createAdminClient,
  createClientWithSession,
  createPublicClient,
  createSessionClient,
  setSessionCookie,
  deleteSessionCookie,
  deletePendingMfaCookie,
  getLoggedInUser,
  getPendingMfaCookie,
  setPendingMfaCookie,
  siteOrigin,
} from "./server"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { rateLimitClientKey, rateLimitExceeded } from "@/lib/auth/rate-limit"
import { currentSlot, workspaceDatabaseId } from "@/lib/workspaces/current"
import { findInvitation } from "@/lib/workspaces/invite-store"
import { getSignupMode, verifySignupAllowed } from "@/lib/auth/signup-policy"
import { getSessionRoleName, workspaceDestination } from "@/lib/auth/guards"
import { appwriteConfig } from "@/lib/appwrite/config"
import { TERMS_VERSION } from "@/lib/legal/content"
import { firstIssue, loginSchema, nameSchema, signupSchema, emailSchema, passwordSchema } from "@/lib/validations"

export interface AuthResult {
  success: boolean
  error?: string
  /** Password accepted, but an MFA challenge must be completed first. */
  mfaRequired?: boolean
  pendingFactor?: string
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

    // Only record acceptance the user actually asserted via the checkbox
    // (the form cannot submit unchecked). Direct action calls without the
    // flag skip recording — the portal gate will prompt them properly.
    if (formData.get("agreeTerms") === "true") {
      try {
        const { account: sessionAccount } = await createSessionClient()
        const me = await sessionAccount.get()
        await sessionAccount.updatePrefs({ ...(me.prefs ?? {}), termsVersion: TERMS_VERSION, termsAcceptedAt: new Date().toISOString() })
      } catch (error) {
        console.error("[auth] recording terms acceptance on sign-up failed", error)
      }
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
    await deletePendingMfaCookie()

    if (await currentSlot()) await workspaceDatabaseId()
    const { account } = await createAdminClient()
    const session = await account.createEmailPasswordSession({ email: parsed.data.email, password: parsed.data.password })

    // MFA gate: password alone must never mint the app session for an
    // MFA-enrolled account. Park the password session in the pending
    // cookie and make the client complete a challenge (verifyMfaChallenge).
    // Detection fails closed: if we cannot establish that this account has
    // no MFA requirement, sign-in stops instead of issuing a session.
    const mfaOutcome = await beginMfaChallengeIfRequired(session.secret)
    if (mfaOutcome === "unavailable") {
      return { success: false, error: "Unable to sign in right now. Please try again." }
    }
    if (mfaOutcome) {
      logActionEvent("sign_in", startedAt, "success")
      return { success: false, mfaRequired: true, pendingFactor: mfaOutcome }
    }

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

type MfaFactor = "totp" | "recoveryCode" | "email" | "phone" | "custom"

/**
 * After password auth: if the account has MFA enabled, start a challenge and
 * park the session in the pending cookie. Returns the factor name when a
 * challenge was started, null when no MFA is required, or "unavailable"
 * when the requirement could not be established (fail closed).
 */
async function beginMfaChallengeIfRequired(sessionSecret: string): Promise<MfaFactor | null | "unavailable"> {
  try {
    const { account: sessionAccount } = await createClientWithSession(sessionSecret)
    const user = await sessionAccount.get().catch(() => null)
    if (user && user.mfa !== true) return null
    const factors = await sessionAccount.listMFAFactors().catch(() => null)
    if (!factors) return user ? null : "unavailable"
    const factor: MfaFactor | null = factors.totp
      ? "totp"
      : factors.recoveryCode
        ? "recoveryCode"
        : factors.email
          ? "email"
          : factors.phone
            ? "phone"
            : null
    const sdkFactor = factor === "totp"
      ? AuthenticationFactor.Totp
      : factor === "recoveryCode"
        ? AuthenticationFactor.Recoverycode
        : factor === "email"
          ? AuthenticationFactor.Email
          : factor === "phone"
            ? AuthenticationFactor.Phone
            : null
    // MFA switched on but no usable factor: fail closed rather than log in
    // without the second factor.
    if (!factor || !sdkFactor) return user?.mfa === true ? "unavailable" : null
    const challenge = await sessionAccount.createMFAChallenge({ factor: sdkFactor })
    await setPendingMfaCookie(sessionSecret, challenge.$id, factor)
    return factor
  } catch (error) {
    console.error("[auth] MFA challenge could not be started", error)
    return "unavailable"
  }
}

/** Complete sign-in: verify the OTP against the parked challenge. */
export async function verifyMfaChallenge(formData: FormData): Promise<AuthResult> {
  const otp = formData.get("otp")
  if (typeof otp !== "string" || !/^\S{6,64}$/.test(otp.trim())) {
    return { success: false, error: "Enter the 6-digit code from your authenticator app (or a recovery code)." }
  }
  const pending = await getPendingMfaCookie()
  if (!pending) {
    return { success: false, error: "Your sign-in session has expired. Please sign in again." }
  }
  // OTP attempts are throttled per challenge + per IP: a 6-digit code must
  // not be brute-forceable against one parked password session.
  const mfaHeaders = await headers()
  if (
    rateLimitExceeded(`mfa-otp:${pending.challengeId}`, 5, 15 * 60_000)
    || rateLimitExceeded(`mfa-otp-ip:${rateLimitClientKey(mfaHeaders)}`, 20, 15 * 60_000)
  ) {
    return { success: false, error: "Too many verification attempts. Please sign in again or wait a few minutes." }
  }
  try {
    const { account } = await createClientWithSession(pending.secret)
    const session = await account.updateMFAChallenge({ challengeId: pending.challengeId, otp: otp.trim() })
    await deletePendingMfaCookie()
    await setSessionCookie(session.secret || pending.secret)
    return { success: true }
  } catch (error) {
    console.error("[auth] MFA challenge failed", error)
    return { success: false, error: "That code is not valid. Check your authenticator app and try again." }
  }
}

export interface MfaStatus {
  enabled: boolean
  totpEnrolled: boolean
  recoveryCodeAvailable: boolean
}

export async function getMfaStatus(): Promise<{ success: boolean; status?: MfaStatus; error?: string }> {
  try {
    const { account } = await createSessionClient()
    const user = await account.get()
    const factors = await account.listMFAFactors().catch(() => null)
    return {
      success: true,
      status: {
        enabled: user.mfa === true,
        totpEnrolled: factors?.totp === true,
        recoveryCodeAvailable: factors?.recoveryCode === true,
      },
    }
  } catch (error) {
    console.error("[auth] MFA status failed", error)
    return { success: false, error: "Could not load two-factor settings." }
  }
}

export async function startMfaEnrollment(): Promise<{ success: boolean; secret?: string; uri?: string; error?: string }> {
  try {
    const { account } = await createSessionClient()
    const authenticator = await account.createMFAAuthenticator({ type: AuthenticatorType.Totp })
    return { success: true, secret: authenticator.secret, uri: authenticator.uri }
  } catch (error) {
    console.error("[auth] MFA enrollment start failed", error)
    return { success: false, error: "Two-factor could not be started. It may not be enabled for this project in the Appwrite Console (Auth → MFA)." }
  }
}

export async function confirmMfaEnrollment(formData: FormData): Promise<{ success: boolean; recoveryCodes?: string[]; error?: string }> {
  const otp = formData.get("otp")
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
    return { success: false, error: "Enter the 6-digit code from your authenticator app." }
  }
  try {
    const { account } = await createSessionClient()
    await account.updateMFAAuthenticator({ type: AuthenticatorType.Totp, otp: otp.trim() })
    const codes = await account.createMFARecoveryCodes().catch(() => null)
    await account.updateMFA(true)
    return { success: true, recoveryCodes: codes?.recoveryCodes }
  } catch (error) {
    console.error("[auth] MFA enrollment confirm failed", error)
    return { success: false, error: "That code is not valid. Add the secret to your app again and confirm with a fresh code." }
  }
}

export async function disableMfa(): Promise<{ success: boolean; error?: string }> {
  try {
    const { account } = await createSessionClient()
    await account.updateMFA(false)
    await account.deleteMFAAuthenticator({ type: AuthenticatorType.Totp }).catch(() => undefined)
    return { success: true }
  } catch (error) {
    console.error("[auth] MFA disable failed", error)
    return { success: false, error: "Two-factor could not be turned off. Try again." }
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
  await deletePendingMfaCookie()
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

/**
 * Email a one-time sign-in link (magic URL) to an EXISTING account.
 *
 * Eligibility + enumeration: only accounts that already exist get a token;
 * unknown addresses silently succeed without sending anything, mirroring
 * password reset. Appwrite sends the mail itself (project mail provider)
 * and redirects to /auth/magic with tokenId+secret. The token completes
 * through the same MFA gate as password sign-in.
 */
export async function requestMagicLink(formData: FormData): Promise<AuthResult> {
  const parsed = emailSchema.safeParse(formData.get("email"))
  if (!parsed.success) return { success: false, error: firstIssue(parsed.error) }
  const email = parsed.data

  const requestHeaders = await headers()
  if (
    rateLimitExceeded(`magic:${email}`, 3, 60 * 60_000)
    || rateLimitExceeded(`magic-ip:${rateLimitClientKey(requestHeaders)}`, 10, 60 * 60_000)
  ) {
    return { success: true }
  }

  try {
    const { users, databases } = await createAdminClient()
    const found = await users.list({ queries: [Query.equal("email", email), Query.limit(1)] })
    const account = found.users[0]
    if (!account) return { success: true }
    // Magic links are a portal convenience; staff keep password+MFA as the
    // primary path. Require an existing portal link so this endpoint can't
    // be used to mint sessions for arbitrary accounts.
    const links = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: appwriteConfig.collections.clientUsers,
      queries: [Query.equal("userId", account.$id), Query.limit(1)],
    })
    if (links.rows.length === 0) return { success: true }

    const { account: publicAccount } = await createPublicClient()
    // Pass the EXISTING account id: Appwrite keeps it for known emails, and
    // a fresh ID would silently mint an orphan account if the account were
    // deleted between the lookup and token creation.
    await publicAccount.createMagicURLToken({
      userId: account.$id,
      email,
      url: `${await siteOrigin()}/auth/magic`,
    })
    return { success: true }
  } catch (error) {
    // Silent success even on failure: returning an error only for eligible
    // addresses would reveal which emails have portal accounts.
    console.error("[auth] magic link request failed", error)
    return { success: true }
  }
}

/** Complete a magic-link sign-in (tokenId+secret from the emailed link). */
export async function completeMagicLogin(tokenId: string, secret: string): Promise<AuthResult> {
  if (
    typeof tokenId !== "string" || !tokenId || tokenId.length > 64
    || typeof secret !== "string" || !secret || secret.length > 512
  ) {
    return { success: false, error: "That sign-in link is incomplete. Request a new one." }
  }
  const requestHeaders = await headers()
  if (rateLimitExceeded(`magic-complete-ip:${rateLimitClientKey(requestHeaders)}`, 10, 15 * 60_000)) {
    return { success: false, error: "Too many sign-in attempts. Please request a new link and try again in a few minutes." }
  }
  try {
    await deleteSessionCookie()
    await deletePendingMfaCookie()
    const { account } = await createPublicClient()
    const session = await account.createSession({ tokenId, secret })

    // Re-check eligibility at completion (request-time checks are advisory):
    // a portal link revoked after the email was sent must not mint a session.
    const { databases } = await createAdminClient()
    const links = await databases.listRows({
      databaseId: await workspaceDatabaseId(), tableId: appwriteConfig.collections.clientUsers,
      queries: [Query.equal("userId", session.userId), Query.limit(1)],
    })
    if (links.rows.length === 0) {
      const { account: sessionAccount } = await createClientWithSession(session.secret)
      await sessionAccount.deleteSession({ sessionId: "current" }).catch(() => undefined)
      return { success: false, error: "This sign-in link is no longer valid for an active portal account. Request a new link or sign in with your password." }
    }

    const mfaOutcome = await beginMfaChallengeIfRequired(session.secret)
    if (mfaOutcome === "unavailable") {
      return { success: false, error: "Unable to sign in right now. Please try again." }
    }
    if (mfaOutcome) {
      return { success: false, mfaRequired: true, pendingFactor: mfaOutcome }
    }

    await setSessionCookie(session.secret)
    return { success: true }
  } catch (error) {
    console.error("[auth] magic link sign-in failed", error)
    return { success: false, error: "That sign-in link has expired or was already used. Request a new one." }
  }
}

/** Where this session belongs (staff dashboard, portal, forced password change). */
export async function getPostLoginDestination(): Promise<string> {
  return workspaceDestination()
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
