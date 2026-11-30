import "server-only"

import { cache } from "react"
import { Query } from "node-appwrite"
import { createAdminClient, getLoggedInUser } from "@/lib/appwrite/server"
import { appwriteConfig } from "@/lib/appwrite/config"
import { AppError } from "@/lib/errors"

/**
 * Server-side authorization guards.
 *
 * Every staff-facing action must resolve access through this module. The
 * session cookie alone is not authorization: portal accounts are ordinary
 * Appwrite users, so a signed-in client user must never reach agency data.
 *
 * Current identity model (until roles are managed in the UI):
 * - A `client_users` link marks an account as a portal account.
 * - Portal accounts are denied staff access unless they hold an admin role.
 * - `client` role is always denied.
 * - Accounts with no role are treated as staff (backward compatible), because
 *   sign-up role assignment is best-effort and there is no admin bootstrap.
 *   Public sign-up is gated separately (see lib/auth/signup-policy.ts).
 */

const DB = appwriteConfig.databaseId
const C = appwriteConfig.collections

const ADMIN_ROLES = new Set(["super_admin", "admin"])

type SessionUser = NonNullable<Awaited<ReturnType<typeof getLoggedInUser>>>

type StaffContext = {
  user: SessionUser
  roleName: string | null
  portalLinked: boolean
}

export const requireUser = cache(async (): Promise<SessionUser> => {
  const user = await getLoggedInUser()
  if (!user) throw new AppError("unauthenticated")
  return user
})

async function resolveRoleName(
  databases: Awaited<ReturnType<typeof createAdminClient>>["databases"],
  userId: string,
): Promise<string | null> {
  const userRoles = await databases.listDocuments(DB, C.userRoles, [
    Query.equal("userId", userId),
    Query.limit(1),
  ])

  const link = userRoles.documents[0] as unknown as { role?: unknown } | undefined
  if (!link) return null

  const role = link.role
  if (typeof role === "object" && role !== null) {
    const name = (role as { name?: unknown }).name
    return typeof name === "string" ? name : null
  }
  if (typeof role === "string" && role) {
    const document = await databases.getDocument(DB, C.roles, role)
    const name = (document as { name?: unknown }).name
    return typeof name === "string" ? name : null
  }
  return null
}

const getStaffContext = cache(async (): Promise<StaffContext> => {
  const user = await requireUser()
  const { databases } = await createAdminClient()

  let roleName: string | null
  let portalLinked: boolean
  try {
    roleName = await resolveRoleName(databases, user.$id)
    const links = await databases.listDocuments(DB, C.clientUsers, [
      Query.equal("userId", user.$id),
      Query.limit(1),
    ])
    portalLinked = links.documents.length > 0
  } catch (error) {
    console.error("[auth] unable to resolve access", error)
    throw new AppError("unavailable", "Unable to verify your access. Please try again.")
  }

  if (roleName === "client") {
    throw new AppError("forbidden", "This account does not have staff access.")
  }

  // Portal accounts receive the default `member` role on sign-up, so a staff
  // role alone is not proof of staff access: only admin roles override a
  // client_users link.
  if (portalLinked && (!roleName || !ADMIN_ROLES.has(roleName))) {
    throw new AppError("forbidden", "This account does not have staff access.")
  }

  return { user, roleName, portalLinked }
})

/** Throw unless the caller may act as agency staff; returns the session user. */
export const requireStaff = cache(async (): Promise<SessionUser> => {
  const context = await getStaffContext()
  return context.user
})

/**
 * Admin client for staff-only operations. Prefer this over createAdminClient()
 * in data actions so a missed explicit guard still fails closed.
 */
export async function createStaffClient() {
  await requireStaff()
  return createAdminClient()
}
