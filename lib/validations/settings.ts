import { z } from "zod"
import { refId } from "./id"
import { positiveMoneySchema } from "./fields"

// ── Workspace Profile (singleton settings) ──────────────────────────────

const gstinSchema = z.string().trim().transform(value => value.toUpperCase()).pipe(
  z.string().max(15).regex(/^[0-9A-Z]{0,15}$/, "GSTIN must be up to 15 letters or digits"),
)

export const workspaceProfileSchema = z.object({
  legalName: z.string().trim().max(200).optional(),
  gstin: gstinSchema.optional(),
  state: z.string().trim().max(50).optional(),
  address: z.string().trim().max(500).optional(),
  email: z.string().trim().email("Invalid email address").max(254).optional(),
  phone: z.string().trim().max(20).optional(),
  bankName: z.string().trim().max(100).optional(),
  accountName: z.string().trim().max(100).optional(),
  accountNumber: z.string().trim().max(50).optional(),
  ifsc: z.string().trim().max(20).optional(),
  pan: z.string().trim().max(15).optional(),
})

export type WorkspaceProfileInput = z.infer<typeof workspaceProfileSchema>

// ── Credit Note ─────────────────────────────────────────────────────────

export const creditNoteSchema = z.object({
  invoiceId: refId("Invoice is required"),
  amount: positiveMoneySchema,
  reason: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
  idempotencyKey: z.string().trim().min(8).max(64).optional(),
})

export type CreditNoteInput = z.infer<typeof creditNoteSchema>
