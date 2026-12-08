import { z } from "zod"
import { dateTimeSchema, optionalDateTimeSchema } from "./dates"

// ── Invoice Item ────────────────────────────────────────────────────────

export const invoiceItemSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be positive"),
})

// ── Invoice ─────────────────────────────────────────────────────────────

export const createInvoiceSchema = z.object({
  clientId: z.string().trim().min(1, "Client is required").max(36),
  projectId: z.string().trim().max(36).optional(),
  quotationId: z.string().trim().max(36).optional(),
  installmentId: z.string().trim().max(36).optional(),
  invoiceNumber: z.string().trim().min(1, "Invoice number is required").max(50),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  discount: z.coerce.number().min(0).default(0),
  issueDate: dateTimeSchema,
  dueDate: dateTimeSchema,
  notes: z.string().trim().max(10000).optional(),
  upiId: z.string().trim().max(100).optional(),
})

export const updateInvoiceSchema = z.object({
  status: z.enum(["draft", "sent", "paid", "partially_paid", "overdue", "cancelled"]).optional(),
  notes: z.string().trim().max(10000).optional(),
  dueDate: optionalDateTimeSchema,
  taxRate: z.coerce.number().min(0).max(100).optional(),
  discount: z.coerce.number().min(0).optional(),
})

// ── Payment ─────────────────────────────────────────────────────────────

export const paymentSchema = z.object({
  invoiceId: z.string().trim().min(1, "Invoice is required").max(36),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  paymentDate: dateTimeSchema,
  paymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque", "card", "other"]),
  reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
})

export type InvoiceItemInput = z.infer<typeof invoiceItemSchema>
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>
export type PaymentInput = z.infer<typeof paymentSchema>
