"use server"

import { Query } from "node-appwrite"
import { z } from "zod"
import { requireUser } from "@/lib/auth/guards"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient } from "@/lib/appwrite/server"
import { currentSlot } from "./current"
import { organizationsTable, slotsTable, slotResources, workspaceDomain } from "./resources"

type Result = { url: string } | { error: string }
const nameSchema = z.string().trim().min(2).max(100)

export async function registerOrganization(form: FormData): Promise<Result> {
  const domain = workspaceDomain(process.env.ZOS_WORKSPACE_DOMAIN)
  if (!domain || await currentSlot()) return { error: "Open the main ZOS site to register an organization." }
  const user = await requireUser()
  const name = nameSchema.safeParse(form.get("name"))
  if (!name.success) return { error: "Enter an organization name between 2 and 100 characters." }

  const { databases } = await createAdminClient()
  const databaseId = appwriteConfig.databaseId
  const url = (slot: string) => `https://${slot}.${domain}/login`
  const owned = async () => {
    const result = await databases.listRows({ databaseId, tableId: organizationsTable, queries: [Query.equal("ownerId", user.$id), Query.limit(1)] })
    return result.rows[0]?.$id
  }

  try {
    const existing = await owned()
    if (existing) return { url: url(existing) }
    let cursor: string | undefined
    while (true) {
      const slots = await databases.listRows({
        databaseId,
        tableId: slotsTable,
        queries: [
          Query.limit(100),
          Query.orderAsc("$id"),
          ...(cursor ? [Query.cursorAfter(cursor)] : []),
        ],
      })
      for (const slot of slots.rows) {
        const target = slotResources(slot.$id).databaseId
        const roles = await databases.listRows({ databaseId: target, tableId: appwriteConfig.collections.roles, queries: [Query.equal("name", "super_admin"), Query.limit(1)] })
        if (!roles.rows.length) continue
        const transactionId = (await databases.createTransaction()).$id
        try {
          await databases.createRow({ databaseId, tableId: organizationsTable, rowId: slot.$id, data: { name: name.data, ownerId: user.$id }, transactionId })
          await databases.createRow({ databaseId: target, tableId: appwriteConfig.collections.userRoles, rowId: user.$id, data: { userId: user.$id, role: roles.rows[0].$id }, transactionId })
          await databases.deleteRow({ databaseId, tableId: slotsTable, rowId: slot.$id, transactionId })
          await databases.updateTransaction({ transactionId, commit: true })
          return { url: url(slot.$id) }
        } catch (error) {
          await databases.updateTransaction({ transactionId, rollback: true }).catch(() => undefined)
          const winner = await owned()
          if (winner) return { url: url(winner) }
          if (![404, 409].includes((error as { code: number }).code)) throw error
        }
      }
      cursor = slots.rows.length === 100 ? slots.rows.at(-1)?.$id : undefined
      if (!cursor) break
    }
    return { error: "No workspace is available right now. Contact your ZOS administrator or try again later." }
  } catch (error) {
    console.error("[organization] registration failed", { code: (error as { code?: number }).code })
    return { error: "Registration could not finish. You can safely try again." }
  }
}
