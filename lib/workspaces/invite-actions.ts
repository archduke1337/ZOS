"use server"

import { randomBytes } from "node:crypto"
import { ID, Query } from "node-appwrite"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient, siteOrigin } from "@/lib/appwrite/server"
import { sendEmail } from "@/lib/email/send"
import { inviteEmail } from "@/lib/email/templates"
import { requireAdmin, requireUser } from "@/lib/auth/guards"
import { emailSchema, idSchema } from "@/lib/validations"
import { TxAbort, withTransaction } from "@/lib/appwrite/transaction"
import { toActionError } from "@/lib/errors"
import { workspaceDatabaseId } from "./current"
import { findInvitation, inviteTable } from "./invite-store"
import { hashInvite, isAllowedStaffEmail } from "./invite-token"
import { TERMS_VERSION } from "@/lib/legal/content"

const C = appwriteConfig.collections
const input = z.object({
  email: emailSchema,
  kind: z.enum(["staff", "client"]),
  targetId: idSchema,
})

function staffEmailDomain(): string {
  return (process.env.ZOS_STAFF_EMAIL_DOMAIN ?? "zocav.tech").trim().toLowerCase().replace(/^@/, "")
}

/**
 * Audit rows for invitation lifecycle events. Written directly (logActivity
 * lives in data-actions) and best-effort: an audit failure must never break
 * the invite flow, but grants/accepts should leave an attributable trail.
 */
async function logInviteActivity(actor: { $id: string; name?: string; email: string }, action: "created" | "updated" | "deleted", target: string, details: string, targetId?: string) {
  try {
    const { databases } = await createAdminClient()
    await databases.createRow({
      databaseId: await workspaceDatabaseId(), tableId: C.activities, rowId: ID.unique(),
      data: {
        userId: actor.$id,
        userName: actor.name || actor.email,
        action,
        target: target.slice(0, 200),
        targetType: "team",
        targetId: targetId ?? null,
        details: details.slice(0, 500),
      },
    })
  } catch (error) {
    console.error("[invite] activity log failed", { error: error instanceof Error ? error.message : "unknown" })
  }
}

/**
 * Build the link and try to send it.
 *
 * Delivery is optional: without a provider the link comes back so the admin can
 * hand it over, which is how every invitation worked before.
 */
async function deliver(input: {
  token: string
  email: string
  kind: "staff" | "client"
  clientName: string
  invitedBy: string
  replyTo: string
}) {
  const path = `/invite?token=${input.token}`
  const message = inviteEmail({
    link: `${await siteOrigin()}${path}`,
    kind: input.kind,
    invitedBy: input.invitedBy,
    workspace: process.env.ZOS_WORKSPACE_NAME || "your workspace",
    clientName: input.kind === "client" ? input.clientName : undefined,
  })
  const delivery = await sendEmail({ to: input.email, subject: message.subject, html: message.html, text: message.text, replyTo: input.replyTo })
  return { path, emailed: delivery.sent, emailError: delivery.sent ? undefined : delivery.reason }
}

/**
 * Send a fresh link for an existing invitation.
 *
 * Only the digested form is stored, so the original link cannot be recovered:
 * resending means issuing a new one and extending the window.
 */
export async function resendWorkspaceInvite(id: string) {
  const { user } = await requireAdmin()
  const parsedId = idSchema.safeParse(id)
  if (!parsedId.success) return { error: "That invitation could not be found." }
  try {
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const invite = await databases.getRow({ databaseId, tableId: inviteTable, rowId: parsedId.data })
    const kind = invite.kind === "staff" ? "staff" : "client"
    if (kind === "staff" && !isAllowedStaffEmail(String(invite.email), staffEmailDomain())) {
      return { error: `Staff invitations can only be sent to @${staffEmailDomain()} addresses.` }
    }
    const target = await databases.getRow({
      databaseId, tableId: kind === "staff" ? C.roles : C.clients, rowId: String(invite.targetId),
    })
    const token = randomBytes(32).toString("hex")
    await databases.updateRow({ databaseId, tableId: inviteTable, rowId: parsedId.data, data: {
      tokenHash: hashInvite(token),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    } })
    await logInviteActivity(user, "updated", String(invite.email), `${kind} invitation resent`, parsedId.data)
    revalidatePath("/team")
    return await deliver({
      token, email: String(invite.email), kind, clientName: target.name,
      invitedBy: user.name || user.email, replyTo: user.email,
    })
  } catch (error) {
    throw toActionError(error, "resend workspace invitation")
  }
}

export async function createWorkspaceInvite(data: unknown) {
  const { user } = await requireAdmin()
  const parsed = input.safeParse(data)
  if (!parsed.success) return { error: "Enter an email address and choose the access to grant." }
  const { email, kind, targetId } = parsed.data
  if (kind === "staff" && !isAllowedStaffEmail(email, staffEmailDomain())) {
    return { error: `Staff invitations can only be sent to @${staffEmailDomain()} addresses.` }
  }
  try {
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const target = await databases.getRow({ databaseId, tableId: kind === "staff" ? C.roles : C.clients, rowId: targetId })
    if (kind === "staff" && target.name !== "member") return { error: "Invitations can grant staff member access. Use the Team page to assign administrators." }
    // One live link per email/access pair: sending again replaces the old one.
    const now = new Date().toISOString()
    const pending = await databases.listRows({ databaseId, tableId: inviteTable, queries: [
      Query.equal("email", email), Query.equal("kind", kind), Query.equal("targetId", targetId),
      Query.greaterThan("expiresAt", now), Query.limit(100),
    ] })
    await Promise.all(pending.rows.map(row => databases.deleteRow({ databaseId, tableId: inviteTable, rowId: row.$id })))
    const token = randomBytes(32).toString("hex")
    await databases.createRow({ databaseId, tableId: inviteTable, rowId: ID.unique(), data: {
      email, kind, targetId, tokenHash: hashInvite(token),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    } })
    await logInviteActivity(user, "created", email, `${kind} invitation created`, targetId)
    revalidatePath("/team")

    return await deliver({ token, email, kind, clientName: target.name, invitedBy: user.name || user.email, replyTo: user.email })
  } catch (error) {
    throw toActionError(error, "create workspace invitation")
  }
}

export async function listWorkspaceInvites() {
  await requireAdmin()
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const now = new Date().toISOString()
  // Opportunistic cleanup: expired rows otherwise linger forever.
  const expired = await databases.listRows({ databaseId, tableId: inviteTable, queries: [
    Query.lessThan("expiresAt", now), Query.limit(100), Query.select(["$id"]),
  ] })
  await Promise.all(expired.rows.map(row => databases.deleteRow({ databaseId, tableId: inviteTable, rowId: row.$id }).catch(() => undefined)))
  const result = await databases.listRows({ databaseId, tableId: inviteTable, queries: [
    Query.greaterThan("expiresAt", now), Query.orderDesc("expiresAt"), Query.limit(100),
    Query.select(["$id", "email", "kind", "targetId", "expiresAt"]),
  ] })
  return result.rows.map(row => ({ id: row.$id, email: String(row.email), kind: String(row.kind), targetId: String(row.targetId), expiresAt: String(row.expiresAt) }))
}

export async function revokeWorkspaceInvite(id: string) {
  const { user } = await requireAdmin()
  if (!idSchema.safeParse(id).success) return
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const invite = await databases.getRow({ databaseId, tableId: inviteTable, rowId: id }).catch(() => null)
  await databases.deleteRow({ databaseId, tableId: inviteTable, rowId: id })
  if (invite) {
    await logInviteActivity(user, "deleted", String(invite.email), `${String(invite.kind)} invitation revoked`, id)
  }
  revalidatePath("/team")
}

export async function acceptWorkspaceInvite(token: string): Promise<{ error?: string }> {
  const user = await requireUser()
  const { databases } = await createAdminClient()
  try {
    const invite = await findInvitation(token, user.email)
    if (!invite) return { error: "This invitation is unavailable for your account. Check the email you signed in with or ask for a new invitation." }
    const databaseId = await workspaceDatabaseId()
    const isStaff = invite.kind === "staff"
    const target = await databases.getRow({ databaseId, tableId: isStaff ? C.roles : C.clients, rowId: invite.targetId })
    if (isStaff && target.name !== "member") return { error: "Ask an administrator for a new invitation." }
    const queries = [Query.equal("userId", user.$id), Query.limit(1)]
    const result = await withTransaction(databases, async transactionId => {
      const [staff, portal] = await Promise.all([
        databases.listRows({ databaseId, tableId: C.userRoles, queries, transactionId }),
        databases.listRows({ databaseId, tableId: C.clientUsers, queries, transactionId }),
      ])
      if (staff.rows.length || portal.rows.length) {
        throw new TxAbort({ error: "This account already has workspace access. Ask your administrator to change it." })
      }
      await databases.createRow({
        databaseId, tableId: isStaff ? C.userRoles : C.clientUsers, rowId: user.$id, transactionId,
        data: isStaff ? { userId: user.$id, role: invite.targetId } : { userId: user.$id, role: "contact", client: invite.targetId },
      })
      await databases.deleteRow({ databaseId, tableId: inviteTable, rowId: invite.$id, transactionId })
      return {}
    })
    await logInviteActivity(user, "created", user.email, `${invite.kind} invitation accepted`, invite.targetId)
    if (invite.kind === "client") {
      const prefs = (user.prefs ?? {}) as unknown as Record<string, unknown>
      // Only backfill an acceptance the server itself recorded at sign-up
      // for the CURRENT version — never a user-writable pref of any vintage.
      const termsVersion = prefs.termsVersion === TERMS_VERSION ? TERMS_VERSION : null
      if (termsVersion) {
        try {
          const acceptedAt = typeof prefs.termsAcceptedAt === "string" && prefs.termsAcceptedAt ? prefs.termsAcceptedAt : new Date().toISOString()
          await databases.createRow({
            databaseId, tableId: C.termsAcceptances, rowId: ID.unique(),
            data: { clientId: invite.targetId, userId: user.$id, userEmail: user.email, termsVersion, ipAddress: null, userAgent: null, acceptedAt },
          })
        } catch (error) {
          console.error("[invite] recording terms acceptance failed", error)
        }
      }
    }
    return result
  } catch (error) {
    if (error instanceof TxAbort) return error.reason as { error: string }
    return { error: "Access could not be saved. Sign in again to check your access or ask for a new invitation." }
  }
}
