"use server"

import { ID } from "node-appwrite"
import { createStaffClient } from "@/lib/auth/guards"
import { appwriteConfig } from "./config"

const B = appwriteConfig.buckets
const { endpoint, projectId } = appwriteConfig

function buildFileUrl(bucketId: string, fileId: string, type: "preview" | "download" = "download", params = "") {
  return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/${type}?project=${projectId}${params}`
}

// Upload avatar image
export async function uploadAvatar(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createStaffClient()
    const result = await storage.createFile(B.avatars, ID.unique(), file)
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
    const result = await storage.createFile(B.documents, ID.unique(), file)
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
    const result = await storage.createFile(B.receipts, ID.unique(), file)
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
    await storage.deleteFile(bucketId, fileId)
    return true
  } catch {
    return false
  }
}
