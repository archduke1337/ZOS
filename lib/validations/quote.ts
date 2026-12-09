import { z } from "zod"
import { refId, optionalRefId } from "./id"
import { optionalDateTimeSchema } from "./dates"
import { discountSchema, documentItemSchema, taxRateSchema } from "./fields"

// ── Quotation Item ──────────────────────────────────────────────────────

export const quotationItemSchema = documentItemSchema.extend({
  serviceId: optionalRefId(),
})

// ── Quotation ───────────────────────────────────────────────────────────

export const quotationStatusSchema = z.enum(["draft", "sent", "accepted", "rejected", "expired"])

export const quotationSchema = z.object({
  clientId: refId("Client is required"),
  projectId: optionalRefId(),
  quotationNumber: z.string().trim().min(1, "Quotation number is required").max(50),
  items: z.array(quotationItemSchema).min(1, "At least one item is required"),
  taxRate: taxRateSchema.default(0),
  discount: discountSchema.default(0),
  validUntil: optionalDateTimeSchema,
  notes: z.string().trim().max(10000).optional(),
})

export type QuotationItemInput = z.infer<typeof quotationItemSchema>
export type QuotationInput = z.infer<typeof quotationSchema>
