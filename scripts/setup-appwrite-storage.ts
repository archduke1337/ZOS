/**
 * Appwrite Storage Buckets Setup Script
 *
 * Run this script to create storage buckets in Appwrite.
 * Before running, set these environment variables:
 * - APPWRITE_ENDPOINT
 * - APPWRITE_PROJECT_ID
 * - APPWRITE_API_KEY
 *
 * Execute with: npx ts-node scripts/setup-appwrite-storage.ts
 */

import { Client, Storage, Permission, Role } from "node-appwrite"

const endpoint = process.env.APPWRITE_ENDPOINT || "https://cloud.appwrite.io/v1"
const projectId = process.env.APPWRITE_PROJECT_ID || ""
const apiKey = process.env.APPWRITE_API_KEY || ""

const client = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey)

const storage = new Storage(client)

const BUCKETS = {
  avatars: "avatars",
  receipts: "receipts",
  files: "files",
}

async function createAvatarsBucket() {
  try {
    await storage.createBucket(BUCKETS.avatars, "Avatars", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    // Update bucket with file type restrictions
    await storage.updateBucket(
      BUCKETS.avatars,
      "Avatars",
      [
        Permission.read(Role.users()),
        Permission.create(Role.users()),
        Permission.update(Role.users()),
        Permission.delete(Role.users()),
      ],
      undefined,
      true, // enabled
      5 * 1024 * 1024, // 5MB max file size
      ["image/jpeg", "image/png", "image/webp", "image/gif"],
    )

    console.log("Avatars bucket created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Avatars bucket already exists")
    } else {
      throw error
    }
  }
}

async function createReceiptsBucket() {
  try {
    await storage.createBucket(BUCKETS.receipts, "Receipts", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await storage.updateBucket(
      BUCKETS.receipts,
      "Receipts",
      [
        Permission.read(Role.users()),
        Permission.create(Role.users()),
        Permission.update(Role.users()),
        Permission.delete(Role.users()),
      ],
      undefined,
      true,
      10 * 1024 * 1024, // 10MB max
      ["image/jpeg", "image/png", "image/webp", "application/pdf"],
    )

    console.log("Receipts bucket created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Receipts bucket already exists")
    } else {
      throw error
    }
  }
}

async function createFilesBucket() {
  try {
    await storage.createBucket(BUCKETS.files, "Files", [
      Permission.read(Role.users()),
      Permission.create(Role.users()),
      Permission.update(Role.users()),
      Permission.delete(Role.users()),
    ])

    await storage.updateBucket(
      BUCKETS.files,
      "Files",
      [
        Permission.read(Role.users()),
        Permission.create(Role.users()),
        Permission.update(Role.users()),
        Permission.delete(Role.users()),
      ],
      undefined,
      true,
      50 * 1024 * 1024, // 50MB max
    )

    console.log("Files bucket created")
  } catch (error: unknown) {
    const err = error as { code?: number }
    if (err.code === 409) {
      console.log("Files bucket already exists")
    } else {
      throw error
    }
  }
}

async function main() {
  console.log("Starting Appwrite storage setup...")

  if (!projectId || !apiKey) {
    console.error("Missing APPWRITE_PROJECT_ID or APPWRITE_API_KEY")
    process.exit(1)
  }

  await createAvatarsBucket()
  await new Promise((r) => setTimeout(r, 500))
  await createReceiptsBucket()
  await new Promise((r) => setTimeout(r, 500))
  await createFilesBucket()

  console.log("\nStorage setup complete!")
  console.log("\nAdd these environment variables to your project:")
  console.log(`NEXT_PUBLIC_APPWRITE_AVATARS_BUCKET_ID=${BUCKETS.avatars}`)
  console.log(`NEXT_PUBLIC_APPWRITE_RECEIPTS_BUCKET_ID=${BUCKETS.receipts}`)
  console.log(`NEXT_PUBLIC_APPWRITE_FILES_BUCKET_ID=${BUCKETS.files}`)
}

main().catch(console.error)
