"use server"

import { ID } from "node-appwrite"
import {
  createAdminClient,
  createSessionClient,
  setSessionCookie,
  deleteSessionCookie,
  getLoggedInUser,
} from "./server"
import { redirect } from "next/navigation"
import { appwriteConfig } from "./config"

export interface AuthResult {
  success: boolean
  error?: string
}

// Sign up new user
export async function signUp(formData: FormData): Promise<AuthResult> {
  const email = formData.get("email") as string
  const password = formData.get("password") as string
  const name = formData.get("name") as string

  if (!email || !password || !name) {
    return { success: false, error: "All fields are required" }
  }

  if (password.length < 8) {
    return { success: false, error: "Password must be at least 8 characters" }
  }

  try {
    const { account } = await createAdminClient()

    const user = await account.create(ID.unique(), email, password, name)
    console.log("[v0] signUp: User created:", user.$id)

    const session = await account.createEmailPasswordSession(email, password)
    console.log("[v0] signUp: Session created:", session.$id)

    await setSessionCookie(session.secret)

    try {
      const { databases } = await createAdminClient()

      await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.team, ID.unique(), {
        name,
        role: "Team Member",
        email,
        avatarId: "",
        hourlyRate: 50,
        userId: user.$id,
      })
      console.log("[v0] signUp: Team member created")
    } catch (teamError) {
      console.log("[v0] signUp: Team member creation skipped (collection may not exist yet)")
    }

    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string; code?: number }
    console.error("[v0] signUp: Error:", err)
    if (err.code === 409) {
      return { success: false, error: "An account with this email already exists" }
    }
    return { success: false, error: err.message || "Failed to create account" }
  }
}

// Sign in existing user
export async function signIn(formData: FormData): Promise<AuthResult> {
  const email = formData.get("email") as string
  const password = formData.get("password") as string

  if (!email || !password) {
    return { success: false, error: "Email and password are required" }
  }

  try {
    await deleteSessionCookie()

    const { account } = await createAdminClient()

    const session = await account.createEmailPasswordSession(email, password)
    console.log("[v0] signIn: Session created:", session.$id)

    await setSessionCookie(session.secret)
    console.log("[v0] signIn: Session cookie set")

    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string }
    console.error("[v0] signIn: Error:", err)
    return { success: false, error: err.message || "Invalid email or password" }
  }
}

// Sign out user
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

// Get current user with team data
export async function getCurrentUser() {
  const user = await getLoggedInUser()
  if (!user) return null

  try {
    const { databases } = await createSessionClient()

    // Find team member record
    const teamMembers = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.team, [])

    const teamMember = teamMembers.documents.find((doc) => doc.userId === user.$id)

    return {
      id: user.$id,
      email: user.email,
      name: user.name,
      teamMember: teamMember || null,
    }
  } catch {
    return {
      id: user.$id,
      email: user.email,
      name: user.name,
      teamMember: null,
    }
  }
}

// Update user profile
export async function updateProfile(formData: FormData): Promise<AuthResult> {
  const name = formData.get("name") as string

  try {
    const { account } = await createSessionClient()
    await account.updateName(name)
    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string }
    return { success: false, error: err.message || "Failed to update profile" }
  }
}

// Update password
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
    const err = error as { message?: string }
    return { success: false, error: err.message || "Failed to update password" }
  }
}
