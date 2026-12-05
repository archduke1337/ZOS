import "server-only"

import { Query } from "node-appwrite"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient } from "@/lib/appwrite/server"
import { workspaceDatabaseId } from "./current"

export const inviteTable = appwriteConfig.collections.workspaceInvites

import { hashInvite, invitationMatches, validInviteToken } from "./invite-token"

export async function findInvitation(token: unknown, email: string) {
  if (!validInviteToken(token)) return null
  const { databases } = await createAdminClient()
  const databaseId = await workspaceDatabaseId()
  const result = await databases.listRows({ databaseId, tableId: inviteTable, queries: [
    Query.equal("tokenHash", hashInvite(token)), Query.limit(1),
    Query.select(["$id", "email", "kind", "targetId", "expiresAt"]),
  ] })
  const invite = result.rows[0]
  if (!invite || !invitationMatches({ email: invite.email, expiresAt: invite.expiresAt }, email)) return null
  return invite
}
