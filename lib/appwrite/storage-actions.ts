"use server"

import { workspaceBucket } from "@/lib/workspaces/current"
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

// Upload document file
export async function uploadDocumentFile(formData: FormData): Promise<{ fileId: string; size: number; mimeType: string } | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createStaffClient()
    const result = await storage.createFile({ bucketId: await workspaceBucket(B.documents), fileId: ID.unique(), file })
    return { fileId: result.$id, size: result.sizeOriginal, mimeType: result.mimeType }
  } catch {
    return null
  }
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

// Get file download URL
export async function getFileUrl(bucketId: string, fileId: string): Promise<string | null> {
  if (!fileId) return null
  return buildFileUrl(bucketId, fileId, "download")
}

// Delete file from any bucket
export async function deleteFile(bucketId: string, fileId: string): Promise<boolean> {
  try {
    const { storage } = await createStaffClient()
    if (!Object.values(B).includes(bucketId)) return false
    await storage.deleteFile({ bucketId: await workspaceBucket(bucketId), fileId })
    return true
  } catch {
    return false
  }
}
