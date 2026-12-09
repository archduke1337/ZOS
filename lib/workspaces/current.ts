import "server-only"
import { cache } from "react"
import { notFound } from "next/navigation"
import { headers } from "next/headers"
import { appwriteConfig } from "@/lib/appwrite/config"
import { createAdminClient } from "@/lib/appwrite/server"
import { AppError, isNotFoundError } from "@/lib/errors"
import { organizationsTable, slotResources, workspaceSlot } from "./resources"

export const currentSlot = cache(async () => workspaceSlot((await headers()).get("host") ?? "", process.env.ZOS_WORKSPACE_DOMAIN))

export const workspaceResources = cache(async () => {
  const slot = await currentSlot()
  if (!slot) return { databaseId: appwriteConfig.databaseId, buckets: appwriteConfig.buckets, name: "ZOS" }
  const { databases } = await createAdminClient()
  try {
    const organization = await databases.getRow({ databaseId: appwriteConfig.databaseId, tableId: organizationsTable, rowId: slot })
    return { ...slotResources(slot), name: String(organization.name) }
  } catch (error) {
    if (isNotFoundError(error)) throw new AppError("not_found", "Workspace not found.")
    throw error
  }
})

export async function workspaceDatabaseId() {
  const { databaseId } = await workspaceResources()
  // Fail loudly instead of querying an empty database ID, which otherwise
  // surfaces as an opaque `unavailable` error on every read.
  if (!databaseId) {
    throw new Error(
      "No Appwrite database configured. Set NEXT_PUBLIC_APPWRITE_DATABASE_ID (single workspace) or ZOS_WORKSPACE_DOMAIN (multi-workspace).",
    )
  }
  return databaseId
}

export async function workspaceBucket(logicalId: string) {
  const key = (Object.keys(appwriteConfig.buckets) as Array<keyof typeof appwriteConfig.buckets>)
    .find(key => appwriteConfig.buckets[key] === logicalId)
  if (!key) throw new AppError("invalid", "Unknown storage bucket.")
  return (await workspaceResources()).buckets[key]
}


export async function requireWorkspacePage() {
  try {
    return await workspaceResources()
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") notFound()
    // A DB/config failure here must not become a server-render error (#441):
    // auth and marketing pages degrade to the apex defaults and let the
    // client-side actions surface the real failure as toasts.
    console.error("[workspace] unable to resolve workspace for page render", error)
    return { databaseId: appwriteConfig.databaseId, buckets: appwriteConfig.buckets, name: "ZOS" }
  }
}
