import { z } from "zod"
import { roundMoney } from "@/lib/finance/money"
import { optionalRefId } from "./id"

/** Field primitives shared across schemas (single source for money/enum fragments). */

const MAX_MONEY = 100_000_000_000

/** Quantize to whole paise at the boundary (shared roundMoney in lib/finance/money). */
const toPaise = roundMoney

export const quantitySchema = z.coerce.number().finite().min(1, "Quantity must be at least 1").max(1_000_000)
export const unitPriceSchema = z.coerce.number().finite().min(0, "Unit price must be positive").max(MAX_MONEY).transform(toPaise)
export const taxRateSchema = z.coerce.number().finite().min(0).max(100)
export const discountSchema = z.coerce.number().finite().min(0).max(MAX_MONEY).transform(toPaise)
export const positiveMoneySchema = z.coerce.number().finite().min(0.01, "Amount must be greater than 0").max(MAX_MONEY).transform(toPaise)

export const documentItemSchema = z.object({
  serviceId: optionalRefId(),
  description: z.string().trim().min(1, "Description is required").max(500),
  quantity: quantitySchema,
  unitPrice: unitPriceSchema,
})

export const invoiceStatusSchema = z.enum(["draft", "sent", "paid", "partially_paid", "overdue", "cancelled"])

export const prioritySchema = z.enum(["low", "medium", "high", "urgent"])
