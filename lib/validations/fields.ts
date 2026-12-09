import { z } from "zod"

/** Field primitives shared across schemas (single source for money/enum fragments). */

export const quantitySchema = z.coerce.number().min(1, "Quantity must be at least 1")
export const unitPriceSchema = z.coerce.number().min(0, "Unit price must be positive")
export const taxRateSchema = z.coerce.number().min(0).max(100)
export const discountSchema = z.coerce.number().min(0)
export const positiveMoneySchema = z.coerce.number().min(0.01, "Amount must be greater than 0")

export const documentItemSchema = z.object({
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: quantitySchema,
  unitPrice: unitPriceSchema,
})

export const invoiceStatusSchema = z.enum(["draft", "sent", "paid", "partially_paid", "overdue", "cancelled"])

export const prioritySchema = z.enum(["low", "medium", "high", "urgent"])
