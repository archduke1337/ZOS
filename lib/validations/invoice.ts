import { z } from "zod"
import { refId, optionalRefId } from "./id"
import { dateTimeSchema, optionalDateTimeSchema } from "./dates"
import { discountSchema, documentItemSchema, invoiceStatusSchema, positiveMoneySchema, taxRateSchema } from "./fields"

// ── Invoice Item ────────────────────────────────────────────────────────

export const invoiceItemSchema = documentItemSchema

// ── Invoice ─────────────────────────────────────────────────────────────

export const createInvoiceSchema = z.object({
  clientId: refId("Client is required"),
  projectId: optionalRefId(),
  quotationId: optionalRefId(),
  installmentId: optionalRefId(),
  invoiceNumber: z.string().trim().min(1, "Invoice number is required").max(50),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
  taxRate: taxRateSchema.default(0),
  discount: discountSchema.default(0),
  issueDate: dateTimeSchema,
  dueDate: dateTimeSchema,
  notes: z.string().trim().max(10000).optional(),
  internalNotes: z.string().trim().max(10000).optional(),
  upiId: z.string().trim().max(100).optional(),
})

export const updateInvoiceSchema = z.object({
  status: invoiceStatusSchema.optional(),
  notes: z.string().trim().max(10000).optional(),
  internalNotes: z.string().trim().max(10000).optional(),
  dueDate: optionalDateTimeSchema,
  taxRate: taxRateSchema.optional(),
  discount: discountSchema.optional(),
})

// ── Payment ─────────────────────────────────────────────────────────────

export const paymentSchema = z.object({
  invoiceId: refId("Invoice is required"),
  amount: positiveMoneySchema,
  paymentDate: dateTimeSchema,
  paymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque", "card", "other"]),
  reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
})

export type InvoiceItemInput = z.infer<typeof invoiceItemSchema>
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>
export type PaymentInput = z.infer<typeof paymentSchema>
