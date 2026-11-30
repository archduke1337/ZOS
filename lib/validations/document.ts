import { z } from "zod"

// ── Document ────────────────────────────────────────────────────────────

export const documentSchema = z.object({
  name: z.string().min(1, "Document name is required"),
  fileId: z.string().min(1, "File ID is required"),
  bucketId: z.string().min(1, "Bucket ID is required"),
  mimeType: z.string().optional(),
  size: z.coerce.number().min(0).optional(),
})

export type DocumentInput = z.infer<typeof documentSchema>

// ── Document Link ───────────────────────────────────────────────────────

export const documentLinkSchema = z.object({
  documentId: z.string().min(1, "Document is required"),
  entityType: z.enum(["project", "task", "client", "case_study", "invoice", "quotation"]),
  entityId: z.string().min(1, "Entity ID is required"),
})

export type DocumentLinkInput = z.infer<typeof documentLinkSchema>
