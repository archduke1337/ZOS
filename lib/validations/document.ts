import { z } from "zod"

// ── Document Link ───────────────────────────────────────────────────────

export const documentLinkSchema = z.object({
  documentId: z.string().trim().min(1, "Document is required").max(36),
  entityType: z.enum(["project", "task", "client", "case_study", "invoice", "quotation"]),
  entityId: z.string().trim().min(1, "Entity ID is required").max(36),
})

export type DocumentLinkInput = z.infer<typeof documentLinkSchema>
