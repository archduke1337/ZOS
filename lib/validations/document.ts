import { z } from "zod"

// ── Document Link ───────────────────────────────────────────────────────

export const documentLinkSchema = z.object({
  documentId: z.string().min(1, "Document is required"),
  entityType: z.enum(["project", "task", "client", "case_study", "invoice", "quotation"]),
  entityId: z.string().min(1, "Entity ID is required"),
})

export type DocumentLinkInput = z.infer<typeof documentLinkSchema>
