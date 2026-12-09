import "server-only"

import { Query } from "node-appwrite"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient } from "@/lib/appwrite/server"
import { workspaceDatabaseId } from "./current"

export const inviteTable = appwriteConfig.collections.workspaceInvites

import { hashInvite, invitationMatches, validInviteToken } from "./invite-token"

async function fetchInviteRow(token: string) {
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const result = await databases.listRows({ databaseId, tableId: inviteTable, queries: [
    Query.equal("tokenHash", hashInvite(token)), Query.limit(1),
    Query.select(["$id", "email", "kind", "targetId", "expiresAt"]),
  ] })
  return result.rows[0] ?? null
}

/** Invite row by token alone (no email check) — for /invite display state only. */
export async function findInvitationByToken(token: unknown) {
  if (!validInviteToken(token)) return null
  return fetchInviteRow(token)
}

export async function findInvitation(token: unknown, email: string) {
  if (!validInviteToken(token)) return null
  const invite = await fetchInviteRow(token)
  if (!invite || !invitationMatches({ email: invite.email, expiresAt: invite.expiresAt }, email)) return null
  return invite
}
