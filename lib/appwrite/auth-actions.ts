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
    const session = await account.createEmailPasswordSession(email, password)
    await setSessionCookie(session.secret)

    // Automatically add user to team collection
    try {
      const { databases } = await createAdminClient()

      const teamMemberData = {
        name,
        role: "Team Member",
        email,
        avatarId: "",
        userId: user.$id, // Link to user profile
      }

      await databases.createDocument(
        appwriteConfig.databaseId,
        appwriteConfig.collections.team,
        ID.unique(),
        teamMemberData
      )
    } catch (teamError) {
      // Log team creation error but don't fail signup
      console.error("Failed to create team member record:", teamError)
      // Still return success as the account was created successfully
    }

    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string; code?: number }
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
    await setSessionCookie(session.secret)

    return { success: true }
  } catch (error: unknown) {
    const err = error as { message?: string }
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
    const user = await getLoggedInUser()
    if (!user) {
      return { success: false, error: "User not authenticated" }
    }

    // Update user account name
    const { account } = await createSessionClient()
    await account.updateName(name)

    // Sync to team member record
    try {
      const { databases } = await createAdminClient()
      const teamMembers = await databases.listDocuments(
        appwriteConfig.databaseId,
        appwriteConfig.collections.team,
        []
      )

      // Find team member with matching userId
      const teamMember = teamMembers.documents.find((member: any) => member.userId === user.$id)
      
      if (teamMember) {
        await databases.updateDocument(
          appwriteConfig.databaseId,
          appwriteConfig.collections.team,
          teamMember.$id,
          { name }
        )
      }
    } catch (teamError) {
      // Team sync is not critical, log but don't fail
      console.error("Failed to sync team member name:", teamError)
    }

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
// Get current user (server action)
export async function getCurrentUserAction() {
  try {
    const user = await getLoggedInUser()
    if (!user) {
      return { success: false, user: null }
    }
    return { success: true, user }
  } catch (error) {
    console.error("[Auth Action] Error fetching user:", error)
    return { success: false, user: null }
  }
}