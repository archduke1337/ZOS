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
  currency: z.enum(["INR", "USD", "EUR", "GBP", "AED"]).default("INR"),
  issueDate: dateTimeSchema,
  dueDate: dateTimeSchema,
  notes: z.string().trim().max(10000).optional(),
  internalNotes: z.string().trim().max(2000).optional(),
}).refine(
  data => data.dueDate.slice(0, 10) >= data.issueDate.slice(0, 10),
  { message: "Due date must be on or after the issue date", path: ["dueDate"] },
)

export const updateInvoiceSchema = z.object({
  status: invoiceStatusSchema.optional(),
  notes: z.string().trim().max(10000).optional(),
  internalNotes: z.string().trim().max(2000).optional(),
  dueDate: optionalDateTimeSchema,
  taxRate: taxRateSchema.optional(),
  discount: discountSchema.optional(),
})

// ── Payment ─────────────────────────────────────────────────────────────

export const paymentSchema = z.object({
  invoiceId: refId("Invoice is required"),
  amount: positiveMoneySchema,
  tdsAmount: z.coerce.number().finite().min(0).max(100_000_000_000).transform((value) => Math.round(value * (1 + Number.EPSILON) * 100) / 100).optional(),
  paymentDate: dateTimeSchema,
  paymentMethod: z.enum(["bank_transfer", "upi", "cash", "cheque", "card", "other"]),
  reference: z.string().trim().max(200).optional(),
  notes: z.string().trim().max(500).optional(),
  // Client-generated per dialog submission: a retry after a lost response
  // replays the same key and returns the original payment instead of
  // booking a second one.
  idempotencyKey: z.string().trim().min(8).max(64).optional(),
})

