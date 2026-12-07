import { z } from "zod"

// ── Quotation Item ──────────────────────────────────────────────────────

export const quotationItemSchema = z.object({
  serviceId: z.string().optional(),
  description: z.string().min(1, "Description is required"),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be positive"),
})

// ── Quotation ───────────────────────────────────────────────────────────

export const quotationStatusSchema = z.enum(["draft", "sent", "accepted", "rejected", "expired"])

export const quotationSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  projectId: z.string().optional(),
  quotationNumber: z.string().min(1, "Quotation number is required"),
  items: z.array(quotationItemSchema).min(1, "At least one item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  discount: z.coerce.number().min(0).default(0),
  validUntil: z.string().optional(),
  notes: z.string().optional(),
})

export type QuotationItemInput = z.infer<typeof quotationItemSchema>
export type QuotationInput = z.infer<typeof quotationSchema>
