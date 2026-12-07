"use server"

import { plainAppwriteData } from "./plain-data"
import { logActionEvent } from "@/lib/action-events"
import { ID, Query } from "node-appwrite"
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
import { currentSlot, workspaceDatabaseId } from "@/lib/workspaces/current"
import { appwriteConfig } from "./config"
import { findInvitation } from "@/lib/workspaces/invite-store"
import { getSignupMode, verifySignupAllowed } from "@/lib/auth/signup-policy"
import { loginSchema, nameSchema, signupSchema, emailSchema, passwordSchema } from "@/lib/validations"
import type { Role, UserRole } from "./types"

export interface AuthResult {
  success: boolean
  error?: string
}


const C = appwriteConfig.collections

// ============================================================================
// SIGN UP
// ============================================================================

export async function signUp(formData: FormData): Promise<AuthResult> {
  const email = (formData.get("email") as string | null) ?? ""
  const password = (formData.get("password") as string | null) ?? ""
  const name = (formData.get("name") as string | null) ?? ""
  const inviteCode = (formData.get("inviteCode") as string | null) ?? undefined

  const parsed = signupSchema.safeParse({ name, email, password, inviteCode })
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid sign-up details" }
  }

  const signupDecision = verifySignupAllowed(inviteCode)
  try {
    const workspaceInvite = formData.get("workspaceInvite")
    if (!signupDecision.allowed && (getSignupMode() === "closed" || !(await findInvitation(workspaceInvite, parsed.data.email)))) {
      return { success: false, error: workspaceInvite ? "Use the email address on a valid invitation." : signupDecision.error }
    }
    if (await currentSlot()) await workspaceDatabaseId()
    const { account } = await createAdminClient()

    await account.create({ userId: ID.unique(), email: parsed.data.email, password: parsed.data.password, name: parsed.data.name })
    const session = await account.createEmailPasswordSession({ email, password })
    await setSessionCookie(session.secret)

    return { success: true }
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      return { success: false, error: "An account with this email already exists" }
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
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid sign-in details" }
  }

  try {
    await deleteSessionCookie()

    if (await currentSlot()) await workspaceDatabaseId()
    const { account } = await createAdminClient()
    const session = await account.createEmailPasswordSession({ email, password })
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

export async function getCurrentUser(): Promise<{
  id: string
  email: string
  name: string
  role: Role | null
} | null> {
  const user = await getLoggedInUser()
  if (!user) return null

  try {
    const { databases } = await createAdminClient()

    // Fetch user role
    const userRoles = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.userRoles, queries: [
      Query.equal("userId", user.$id),
      Query.limit(1),
    ] })

    let role: Role | null = null
    if (userRoles.rows.length > 0) {
      const ur = userRoles.rows[0] as unknown as UserRole
      if (typeof ur.role === "object" && ur.role !== null) {
        role = ur.role as unknown as Role
      } else {
        try {
          role = (await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.roles, rowId: ur.role })) as unknown as Role
        } catch {
          // Role document may not exist
        }
      }
    }

    return {
      id: user.$id,
      email: user.email,
      name: user.name,
      role: plainAppwriteData(role),
    }
  } catch {
    return {
      id: user.$id,
      email: user.email,
      name: user.name,
      role: null,
    }
  }
}

/** Wrapper used by AuthProvider – returns raw Appwrite user for client-side context */
export async function getCurrentUserAction(): Promise<{
  success: boolean
  user: { $id: string; name: string; email: string } | null
}> {
  try {
    const user = await getLoggedInUser()
    if (!user) return { success: false, user: null }
    return { success: true, user: { $id: user.$id, name: user.name, email: user.email } }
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
  if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid email address" }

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
  const userId = formData.get("userId")
  const secret = formData.get("secret")
  const password = passwordSchema.safeParse(formData.get("password"))
  const confirmation = formData.get("confirmPassword")

  if (typeof userId !== "string" || !userId || typeof secret !== "string" || !secret) {
    return { success: false, error: "That reset link is incomplete. Request a new one." }
  }
  if (!password.success) return { success: false, error: password.error.issues[0]?.message ?? "Invalid password" }
  if (password.data !== confirmation) return { success: false, error: "Both passwords must match." }

  try {
    const { account } = await createPublicClient()
    await account.updateRecovery({ userId, secret, password: password.data })
    logActionEvent("sign_in", performance.now(), "success")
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

// ============================================================================
// PROFILE MANAGEMENT
// ============================================================================

export async function updateProfile(formData: FormData): Promise<AuthResult> {
  const parsed = nameSchema.safeParse(formData.get("name"))
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid name" }
  }
  const name = parsed.data

  try {
    const user = await getLoggedInUser()
    if (!user) {
      return { success: false, error: "User not authenticated" }
    }

    const { account } = await createSessionClient()
    await account.updateName({ name })

    try {
      const { databases } = await createAdminClient()
      const databaseId = await workspaceDatabaseId()
      let cursor: string | undefined
      do {
        const memberships = await databases.listRows({
          databaseId,
          tableId: C.teamMembers,
          queries: [
            Query.equal("userId", user.$id),
            Query.limit(100),
            ...(cursor ? [Query.cursorAfter(cursor)] : []),
          ],
        })
        for (const membership of memberships.rows) {
          await databases.updateRow({ databaseId, tableId: C.teamMembers, rowId: membership.$id, data: { userName: name } })
        }
        cursor = memberships.rows.length === 100 ? memberships.rows.at(-1)?.$id : undefined
      } while (cursor)
    } catch (syncError: unknown) {
      console.error("[auth] team profile sync failed", syncError)
      return { success: false, error: "Name updated, but team profile synchronization failed. Please try again." }
    }

    revalidatePath("/profile")
    revalidatePath("/team")
    return { success: true }
  } catch (error: unknown) {
    console.error("[auth] profile update failed", error)
    return { success: false, error: "Unable to update your profile. Please try again." }
  }
}

export async function updatePassword(formData: FormData): Promise<AuthResult> {
  const currentPassword = formData.get("currentPassword") as string
  const newPassword = formData.get("newPassword") as string

  if (typeof newPassword !== "string" || typeof currentPassword !== "string" || newPassword.length < 8) {
    return { success: false, error: "New password must be at least 8 characters" }
  }

  try {
    const { account } = await createSessionClient()
    await account.updatePassword({ password: newPassword, oldPassword: currentPassword })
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
