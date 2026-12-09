import "server-only"

import { cache } from "react"
import { Query } from "node-appwrite"
import { createAdminClient, getLoggedInUser } from "@/lib/appwrite/server"
import { workspaceDatabaseId } from "@/lib/workspaces/current"
import { appwriteConfig } from "@/lib/appwrite/config"
import { AppError } from "@/lib/errors"
import { canActAsStaff, canManageFinance, isAdminRole } from "@/lib/auth/capabilities"

/**
 * Server-side authorization guards.
 *
 * Every staff-facing action must resolve access through this module. The
 * session cookie alone is not authorization: portal accounts are ordinary
 * Appwrite users, so a signed-in client user must never reach agency data.
 *
 * Staff access requires an assigned staff role. Only admins may also have a portal link.
 */


const C = appwriteConfig.collections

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

/**
 * The signed-in user's staff role name, or null. Unlike the guards this never
 * throws for portal-only accounts, so the client session can advertise the
 * role for UI gating (the server still enforces every write).
 */
export const getSessionRoleName = cache(async (): Promise<string | null> => {
  const user = await getLoggedInUser()
  if (!user) return null
  try {
    const { databases } = await createAdminClient()
    return await resolveRoleName(databases, user.$id)
  } catch {
    return null
  }
})

async function resolveRoleName(
  databases: Awaited<ReturnType<typeof createAdminClient>>["databases"],
  userId: string,
): Promise<string | null> {
  const userRoles = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.userRoles, queries: [
    Query.equal("userId", userId),
    Query.limit(1),
  ] })

  const link = userRoles.rows[0] as unknown as { role?: unknown } | undefined
  if (!link) return null

  const role = link.role
  if (typeof role === "object" && role !== null) {
    const name = (role as { name?: unknown }).name
    return typeof name === "string" ? name : null
  }
  if (typeof role === "string" && role) {
    const document = await databases.getRow({ databaseId: await workspaceDatabaseId(), tableId: C.roles, rowId: role })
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
    const links = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, queries: [
      Query.equal("userId", user.$id),
      Query.limit(1),
    ] })
    portalLinked = links.rows.length > 0
  } catch (error) {
    console.error("[auth] unable to resolve access", error)
    throw new AppError("unavailable", "Unable to verify your access. Please try again.")
  }

  if (!canActAsStaff({ roleName, portalLinked })) {
    throw new AppError("forbidden", "This account does not have staff access.")
  }

  return { user, roleName, portalLinked }
})

/**
 * A temporary/bootstrap password must be rotated before it can be used for
 * anything else. Enforced here, not just in the login redirect: server
 * actions are public endpoints and UI routing is not a security boundary.
 * (updatePassword itself uses the session client directly, so it stays
 * reachable while this blocks every staff action.)
 */
function assertPasswordCurrent(user: SessionUser) {
  if (user.prefs?.mustChangePassword === true) {
    throw new AppError("forbidden", "Please change your temporary password before continuing.")
  }
}

/** Throw unless the caller may act as agency staff; returns the session user. */
export const requireStaff = cache(async (): Promise<SessionUser> => {
  const context = await getStaffContext()
  assertPasswordCurrent(context.user)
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

export const isWorkspaceAdmin = cache(async () => {
  const { roleName } = await getStaffContext()
  return isAdminRole(roleName)
})

export async function requireAdmin() {
  const { user, roleName } = await getStaffContext()
  assertPasswordCurrent(user)
  if (!roleName || !isAdminRole(roleName)) throw new AppError("forbidden")
  return { user, roleName }
}

/**
 * Guard for money documents: invoices, quotations, payments, budgets and
 * installments. Members keep delivery, time logs and expenses.
 */
export const requireFinanceWrite = cache(async () => {
  const { user, roleName } = await getStaffContext()
  assertPasswordCurrent(user)
  if (!canManageFinance(roleName)) {
    throw new AppError("forbidden", "Only workspace administrators can change invoices, quotations, payments and budgets.")
  }
  return user
})

export const workspaceDestination = cache(async () => {
  const user = await getLoggedInUser()
  if (!user) return "/login"
  try {
    // Internal context (not requireStaff) so the must-change check below can
    // route to /profile instead of requireStaff's forbidden.
    await getStaffContext()
    if (user.prefs?.mustChangePassword === true) return "/profile"
    return "/dashboard"
  } catch (error) {
    // Auth pages call this during render. Rethrowing a transient config/DB
    // failure there surfaces as a server-render error (React #441 in
    // production) and strands the user off the login form, so degrade to
    // /login instead and keep the detail in the server log.
    if (!(error instanceof AppError) || error.code !== "forbidden") {
      console.error("[auth] unable to resolve workspace destination", error)
      return "/login"
    }
  }
  try {
    const { databases } = await createAdminClient()
    const links = await databases.listRows({ databaseId: await workspaceDatabaseId(), tableId: C.clientUsers, queries: [Query.equal("userId", user.$id), Query.limit(1)] })
    return links.rows.length ? "/portal" : "/access"
  } catch (error) {
    console.error("[auth] unable to resolve portal link", error)
    return "/login"
  }
})
