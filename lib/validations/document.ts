import { z } from "zod"
import { refId } from "./id"

// ── Document Link ───────────────────────────────────────────────────────

export const documentLinkSchema = z.object({
  documentId: refId("Document is required"),
  entityType: z.enum(["project", "task", "client", "case_study", "invoice", "quotation"]),
  entityId: refId("Entity ID is required"),
})

export type DocumentLinkInput = z.infer<typeof documentLinkSchema>
