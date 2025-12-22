"use server"

import { ID } from "node-appwrite"
import { createSessionClient } from "./server"
import { appwriteConfig } from "./config"

// Upload avatar
export async function uploadAvatar(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createSessionClient()

    const result = await storage.createFile(appwriteConfig.buckets.avatars, ID.unique(), file)

    return result.$id
  } catch (error) {
    console.error("Failed to upload avatar:", error)
    return null
  }
}

// Get avatar URL
export async function getAvatarUrl(fileId: string): Promise<string | null> {
  if (!fileId) return null

  try {
    const { storage } = await createSessionClient()
    const result = storage.getFilePreview(appwriteConfig.buckets.avatars, fileId, 200, 200)
    return result.href
  } catch {
    return null
  }
}

// Upload receipt
export async function uploadReceipt(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createSessionClient()

    const result = await storage.createFile(appwriteConfig.buckets.receipts, ID.unique(), file)

    return result.$id
  } catch (error) {
    console.error("Failed to upload receipt:", error)
    return null
  }
}

// Get receipt URL
export async function getReceiptUrl(fileId: string): Promise<string | null> {
  if (!fileId) return null

  try {
    const { storage } = await createSessionClient()
    const result = storage.getFileView(appwriteConfig.buckets.receipts, fileId)
    return result.href
  } catch {
    return null
  }
}

// Upload general file
export async function uploadFile(formData: FormData): Promise<string | null> {
  try {
    const file = formData.get("file") as File
    if (!file) return null

    const { storage } = await createSessionClient()

    const result = await storage.createFile(appwriteConfig.buckets.files, ID.unique(), file)

    return result.$id
  } catch (error) {
    console.error("Failed to upload file:", error)
    return null
  }
}

// Delete file
export async function deleteFile(bucketId: string, fileId: string): Promise<boolean> {
  try {
    const { storage } = await createSessionClient()
    await storage.deleteFile(bucketId, fileId)
    return true
  } catch {
    return false
  }
}
