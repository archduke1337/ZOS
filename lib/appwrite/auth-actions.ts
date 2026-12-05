"use server"

import { Account, ID, Query } from "node-appwrite"
import {
  createAdminClient,
  createBasicClient,
  createSessionClient,
  setSessionCookie,
  deleteSessionCookie,
  getLoggedInUser,
} from "./server"
import { redirect } from "next/navigation"
import { appwriteConfig } from "./config"
import { verifySignupAllowed } from "@/lib/auth/signup-policy"
import { loginSchema, signupSchema } from "@/lib/validations"
import type { Role, UserRole } from "./types"

export interface AuthResult {
  success: boolean
  error?: string
}

const DB = appwriteConfig.databaseId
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
  if (!signupDecision.allowed) {
    return { success: false, error: signupDecision.error }
  }

  try {
    const { account } = await createAdminClient()

    const user = await account.create(ID.unique(), email, password, name)
    const sessionAccount = new Account(await createBasicClient())
    const session = await sessionAccount.createEmailPasswordSession(email, password)
    await setSessionCookie(session.secret)

    // Assign default "member" role to new user
    try {
      const { databases } = await createAdminClient()

      // Find the "member" role
      const roles = await databases.listDocuments(DB, C.roles, [
        Query.equal("name", "member"),
        Query.limit(1),
      ])

      if (roles.documents.length > 0) {
        await databases.createDocument(DB, C.userRoles, ID.unique(), {
          userId: user.$id,
          role: roles.documents[0].$id,
        })
      }
    } catch (roleError) {
      console.error("Failed to assign default role:", roleError)
    }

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
  const email = (formData.get("email") as string | null) ?? ""
  const password = (formData.get("password") as string | null) ?? ""

  const parsed = loginSchema.safeParse({ email, password })
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message ?? "Invalid sign-in details" }
  }

  try {
    await deleteSessionCookie()

    const account = new Account(await createBasicClient())
    const session = await account.createEmailPasswordSession(email, password)
    await setSessionCookie(session.secret)

    return { success: true }
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 401) {
      return { success: false, error: "Invalid email or password" }
    }
    console.error("[auth] sign-in failed", error)
    return { success: false, error: "Unable to sign in right now. Please try again." }
  }
}

// ============================================================================
// SIGN OUT
// ============================================================================

export async function signOut(): Promise<void> {
  try {
    const { account } = await createSessionClient()
    await account.deleteSession("current")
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
    const userRoles = await databases.listDocuments(DB, C.userRoles, [
      Query.equal("userId", user.$id),
      Query.limit(1),
    ])

    let role: Role | null = null
    if (userRoles.documents.length > 0) {
      const ur = userRoles.documents[0] as unknown as UserRole
      if (typeof ur.role === "object" && ur.role !== null) {
        role = ur.role as unknown as Role
      } else {
        try {
          role = (await databases.getDocument(DB, C.roles, ur.role)) as unknown as Role
        } catch {
          // Role document may not exist
        }
      }
    }

    return {
      id: user.$id,
      email: user.email,
      name: user.name,
      role,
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
  user: Awaited<ReturnType<typeof getLoggedInUser>>
}> {
  try {
    const user = await getLoggedInUser()
    if (!user) return { success: false, user: null }
    return { success: true, user }
  } catch {
    return { success: false, user: null }
  }
}

// ============================================================================
// PROFILE MANAGEMENT
// ============================================================================

export async function updateProfile(formData: FormData): Promise<AuthResult> {
  const name = formData.get("name") as string

  try {
    const user = await getLoggedInUser()
    if (!user) {
      return { success: false, error: "User not authenticated" }
    }

    const { account } = await createSessionClient()
    await account.updateName(name)

    return { success: true }
  } catch (error: unknown) {
    console.error("[auth] profile update failed", error)
    return { success: false, error: "Unable to update your profile. Please try again." }
  }
}

export async function updatePassword(formData: FormData): Promise<AuthResult> {
  const currentPassword = formData.get("currentPassword") as string
  const newPassword = formData.get("newPassword") as string

  if (newPassword.length < 8) {
    return { success: false, error: "New password must be at least 8 characters" }
  }

  try {
    const { account } = await createSessionClient()
    await account.updatePassword(newPassword, currentPassword)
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
