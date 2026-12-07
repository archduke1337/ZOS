import { z } from "zod"

// ── Invoice Item ────────────────────────────────────────────────────────

export const invoiceItemSchema = z.object({
  description: z.string().min(1, "Description is required"),
  quantity: z.coerce.number().min(1, "Quantity must be at least 1"),
  unitPrice: z.coerce.number().min(0, "Unit price must be positive"),
})

// ── Invoice ─────────────────────────────────────────────────────────────

export const createInvoiceSchema = z.object({
  clientId: z.string().min(1, "Client is required"),
  projectId: z.string().optional(),
  quotationId: z.string().optional(),
  installmentId: z.string().optional(),
  invoiceNumber: z.string().min(1, "Invoice number is required"),
  items: z.array(invoiceItemSchema).min(1, "At least one item is required"),
  taxRate: z.coerce.number().min(0).max(100).default(0),
  discount: z.coerce.number().min(0).default(0),
  issueDate: z.string().min(1, "Issue date is required"),
  dueDate: z.string().min(1, "Due date is required"),
  notes: z.string().optional(),
  upiId: z.string().optional(),
})

export const updateInvoiceSchema = z.object({
  status: z.enum(["draft", "sent", "paid", "partially_paid", "overdue", "cancelled"]).optional(),
  notes: z.string().optional(),
  dueDate: z.string().optional(),
  taxRate: z.coerce.number().min(0).max(100).optional(),
  discount: z.coerce.number().min(0).optional(),
})

// ── Payment ─────────────────────────────────────────────────────────────

export const paymentSchema = z.object({
  invoiceId: z.string().min(1, "Invoice is required"),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  paymentDate: z.string().min(1, "Payment date is required"),
  paymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque", "card", "other"]),
  reference: z.string().optional(),
  notes: z.string().optional(),
})

export type InvoiceItemInput = z.infer<typeof invoiceItemSchema>
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>
export type PaymentInput = z.infer<typeof paymentSchema>
