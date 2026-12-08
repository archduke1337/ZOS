import { z } from "zod"
import { optionalDateTimeSchema } from "./dates"

// ── Quotation Item ──────────────────────────────────────────────────────

export const quotationItemSchema = z.object({
  serviceId: z.string().trim().max(36).optional(),
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be positive"),
})

// ── Quotation ───────────────────────────────────────────────────────────

export const quotationStatusSchema = z.enum(["draft", "sent", "accepted", "rejected", "expired"])

export const quotationSchema = z.object({
  clientId: z.string().trim().min(1, "Client is required").max(36),
  projectId: z.string().trim().max(36).optional(),
  quotationNumber: z.string().trim().min(1, "Quotation number is required").max(50),
  items: z.array(quotationItemSchema).min(1, "At least one item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  discount: z.coerce.number().min(0).default(0),
  validUntil: optionalDateTimeSchema,
  notes: z.string().trim().max(10000).optional(),
})

export type QuotationItemInput = z.infer<typeof quotationItemSchema>
export type QuotationInput = z.infer<typeof quotationSchema>
