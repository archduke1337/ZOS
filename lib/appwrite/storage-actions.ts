"use server"

import { workspaceBucket, workspaceDatabaseId } from "@/lib/workspaces/current"
import { createStaffClient } from "@/lib/auth/guards"
import { appwriteConfig } from "./config"
import { assertInput, idSchema } from "@/lib/validations"
import { isNotFoundError, toActionError } from "@/lib/errors"

const B = appwriteConfig.buckets
const { endpoint, projectId } = appwriteConfig

async function buildFileUrl(bucketId: string, fileId: string, type: "preview" | "download" = "download", params = "") {
  if (!Object.values(B).includes(bucketId)) return null
  const { tokens } = await createStaffClient()
  bucketId = await workspaceBucket(bucketId)
  const token = await tokens.createFileToken({ bucketId, fileId, expire: new Date(Date.now() + 300_000).toISOString() })
  return `${endpoint}/storage/buckets/${bucketId}/files/${fileId}/${type}?project=${projectId}&token=${encodeURIComponent(token.secret)}${params}`
}

export async function getDocumentDownloadUrl(id: string): Promise<string | null> {
  try {
    assertInput(idSchema, id)
    const { databases } = await createStaffClient()
    const document = await databases.getRow({
      databaseId: await workspaceDatabaseId(),
      tableId: appwriteConfig.collections.documents,
      rowId: id,
    })
    return buildFileUrl(document.bucketId, document.fileId)
  } catch (error) {
    if (isNotFoundError(error)) return null
    throw toActionError(error, "document download")
  }
}
