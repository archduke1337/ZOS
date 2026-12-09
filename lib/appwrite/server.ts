import "server-only"

import { cache } from "react"
import { Client, Account, TablesDB, Storage, Tokens, Users } from "node-appwrite"
import { connection } from "next/server"
import { cookies, headers } from "next/headers"
import { appwriteConfig } from "./config"

const SESSION_COOKIE = "zocav-session"

// Create admin client with API key
export async function createAdminClient() {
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
      return new TablesDB(client)
    },
    get storage() {
      return new Storage(client)
    },
    get tokens() {
      return new Tokens(client)
    },
    get users() {
      return new Users(client)
    },
  }
}

/**
 * Client with neither a key nor a session.
 *
 * Password recovery is a guest endpoint: authenticating the server would skip
 * the per-user flow that produces the emailed link.
 */
export async function createPublicClient() {
  const client = new Client().setEndpoint(appwriteConfig.endpoint).setProject(appwriteConfig.projectId)
  return {
    get account() {
      return new Account(client)
    },
  }
}

/** Absolute origin for links that Appwrite puts in email. */
export async function siteOrigin() {
  const requestHeaders = await headers()
  const host = requestHeaders.get("host") ?? "localhost:3000"
  const forwarded = requestHeaders.get("x-forwarded-proto")
  const isLocal = host.startsWith("localhost") || host.startsWith("127.")
  const proto = forwarded === "https" || forwarded === "http" ? forwarded : isLocal ? "http" : "https"
  return `${proto}://${host}`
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
      return new TablesDB(client)
    },
    get storage() {
      return new Storage(client)
    },
  }
}

// Get current logged in user (once per request: guards, actions, and the
// activity logger all need it and previously refetched the account each time)
export const getLoggedInUser = cache(async () => {
  await connection()
  try {
    const { account } = await createSessionClient()
    const user = await account.get()
    return user
  } catch {
    return null
  }
})

// Set session cookie
export async function setSessionCookie(secret: string) {
  const cookieStore = await cookies()

  cookieStore.set(SESSION_COOKIE, secret, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30, // 30 days
  })
}

// Delete session cookie
export async function deleteSessionCookie() {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
}
