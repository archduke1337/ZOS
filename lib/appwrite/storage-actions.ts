"use server"

import { workspaceBucket, workspaceDatabaseId } from "@/lib/workspaces/current"
import { ID } from "node-appwrite"
import { createStaffClient } from "@/lib/auth/guards"
import { appwriteConfig } from "./config"

const B = appwriteConfig.buckets
const { endpoint, projectId } = appwriteConfig

async function buildFileUrl(bucketId: string, fileId: string, type: "preview" | "download" = "download", params = "") {
  if (!Object.values(B).includes(bucketId)) return null
  const { tokens } = await createStaffClient()
  bucketId = await workspaceBucket(bucketId)
  const token = await tokens.createFileToken({ bucketId, fileId, expire: new Date(Date.now() + 300_000).toISOString() })
  return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/${type}?project=${projectId}&token=${encodeURIComponent(token.secret)}${params}`
}

// Upload avatar image
export async function uploadAvatar(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createStaffClient()
    const result = await storage.createFile({ bucketId: await workspaceBucket(B.avatars), fileId: ID.unique(), file })
    return result.$id
  } catch {
    return null
  }
}

// Get avatar preview URL
export async function getAvatarUrl(fileId: string): Promise<string | null> {
  if (!fileId) return null
  return buildFileUrl(B.avatars, fileId, "preview", "&width=200&height=200")
}

// Upload receipt file
export async function uploadReceipt(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createStaffClient()
    const result = await storage.createFile({ bucketId: await workspaceBucket(B.receipts), fileId: ID.unique(), file })
    return result.$id
  } catch {
    return null
  }
}

export async function getDocumentDownloadUrl(id: string): Promise<string | null> {
  if (typeof id !== "string" || !id || id.length > 36) return null
  const { databases } = await createStaffClient()
  const document = await databases.getRow({
    databaseId: await workspaceDatabaseId(),
    tableId: appwriteConfig.collections.documents,
    rowId: id,
  })
  return buildFileUrl(document.bucketId, document.fileId)
}
