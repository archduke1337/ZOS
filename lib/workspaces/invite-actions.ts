"use server"

import { randomBytes } from "node:crypto"
import { ID, Query } from "node-appwrite"
import { revalidatePath } from "next/cache"
import { z } from "zod"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient, siteOrigin } from "@/lib/appwrite/server"
import { sendEmail } from "@/lib/email/resend"
import { inviteEmail } from "@/lib/email/templates"
import { requireAdmin, requireUser } from "@/lib/auth/guards"
import { toActionError } from "@/lib/errors"
import { workspaceDatabaseId } from "./current"
import { findInvitation, inviteTable } from "./invite-store"
import { hashInvite } from "./invite-token"

const C = appwriteConfig.collections
const input = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  kind: z.enum(["staff", "client"]),
  targetId: z.string().min(1).max(36),
})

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
  const parsedId = z.string().min(1).max(36).safeParse(id)
  if (!parsedId.success) return { error: "That invitation could not be found." }
  try {
    const { databases } = await createAdminClient()
    const databaseId = await workspaceDatabaseId()
    const invite = await databases.getRow({ databaseId, tableId: inviteTable, rowId: parsedId.data })
    const kind = invite.kind === "staff" ? "staff" : "client"
    const target = await databases.getRow({
      databaseId, tableId: kind === "staff" ? C.roles : C.clients, rowId: String(invite.targetId),
    })
    const token = randomBytes(32).toString("hex")
    await databases.updateRow({ databaseId, tableId: inviteTable, rowId: parsedId.data, data: {
      tokenHash: hashInvite(token),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    } })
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
    Query.select(["$id", "email", "kind", "expiresAt"]),
  ] })
  return result.rows.map(row => ({ id: row.$id, email: String(row.email), kind: String(row.kind), expiresAt: String(row.expiresAt) }))
}

export async function revokeWorkspaceInvite(id: string) {
  await requireAdmin()
  if (!z.string().min(1).max(36).safeParse(id).success) return
  const { databases } = await createAdminClient()
  await databases.deleteRow({ databaseId: await workspaceDatabaseId(), tableId: inviteTable, rowId: id })
  revalidatePath("/team")
}

export async function acceptWorkspaceInvite(token: string) {
  const user = await requireUser()
  const { databases } = await createAdminClient()
  let transactionId: string | undefined
  try {
    const invite = await findInvitation(token, user.email)
    if (!invite) return { error: "This invitation is unavailable for your account. Check the email you signed in with or ask for a new invitation." }
    const databaseId = await workspaceDatabaseId()
    const isStaff = invite.kind === "staff"
    const target = await databases.getRow({ databaseId, tableId: isStaff ? C.roles : C.clients, rowId: invite.targetId })
    if (isStaff && target.name !== "member") return { error: "Ask an administrator for a new invitation." }
    const queries = [Query.equal("userId", user.$id), Query.limit(1)]
    transactionId = (await databases.createTransaction()).$id
    const [staff, portal] = await Promise.all([
      databases.listRows({ databaseId, tableId: C.userRoles, queries, transactionId }),
      databases.listRows({ databaseId, tableId: C.clientUsers, queries, transactionId }),
    ])
    if (staff.rows.length || portal.rows.length) {
      await databases.updateTransaction({ transactionId, rollback: true })
      return { error: "This account already has workspace access. Ask your administrator to change it." }
    }
    await databases.createRow({
      databaseId, tableId: isStaff ? C.userRoles : C.clientUsers, rowId: user.$id, transactionId,
      data: isStaff ? { userId: user.$id, role: invite.targetId } : { userId: user.$id, role: "contact", client: invite.targetId },
    })
    await databases.deleteRow({ databaseId, tableId: inviteTable, rowId: invite.$id, transactionId })
    await databases.updateTransaction({ transactionId, commit: true })
    return {}
  } catch {
    if (transactionId) await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
    return { error: "Access could not be saved. Sign in again to check your access or ask for a new invitation." }
  }
}
