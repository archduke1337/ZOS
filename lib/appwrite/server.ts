"use server"

import { Client, Account, Databases, Storage, Users } from "node-appwrite"
import { cookies } from "next/headers"
import { appwriteConfig } from "./config"

const SESSION_COOKIE = "zocav-session"

function logServerConfig() {
  console.log("[v0] Server Appwrite Config:", {
    endpoint: appwriteConfig.endpoint || "MISSING",
    projectId: appwriteConfig.projectId || "MISSING",
    hasApiKey: !!process.env.APPWRITE_API_KEY,
  })
}

// Create admin client with API key
export async function createAdminClient() {
  logServerConfig()

  if (!appwriteConfig.endpoint || !appwriteConfig.projectId) {
    throw new Error(
      `Appwrite configuration missing. Please check your environment variables: NEXT_PUBLIC_APPWRITE_ENDPOINT and NEXT_PUBLIC_APPWRITE_PROJECT`,
    )
  }

  if (!process.env.APPWRITE_API_KEY) {
    throw new Error("APPWRITE_API_KEY environment variable is missing")
  }

  const client = new Client()
    .setEndpoint(appwriteConfig.endpoint)
    .setProject(appwriteConfig.projectId)
    .setKey(process.env.APPWRITE_API_KEY!)

  return {
    get account() {
      return new Account(client)
    },
    get databases() {
      return new Databases(client)
    },
    get storage() {
      return new Storage(client)
    },
    get users() {
      return new Users(client)
    },
  }
}

// Create session client for authenticated user
export async function createSessionClient() {
  const client = new Client().setEndpoint(appwriteConfig.endpoint).setProject(appwriteConfig.projectId)

  const cookieStore = await cookies()
  const session = cookieStore.get(SESSION_COOKIE)

  if (!session || !session.value) {
    throw new Error("No session")
  }

  client.setSession(session.value)

  return {
    get account() {
      return new Account(client)
    },
    get databases() {
      return new Databases(client)
    },
    get storage() {
      return new Storage(client)
    },
  }
}

// Get current logged in user
export async function getLoggedInUser() {
  try {
    const { account } = await createSessionClient()
    return await account.get()
  } catch {
    return null
  }
}

// Set session cookie
export async function setSessionCookie(secret: string) {
  const cookieStore = await cookies()
  cookieStore.set(SESSION_COOKIE, secret, {
    path: "/",
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  })
}

// Delete session cookie
export async function deleteSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}
