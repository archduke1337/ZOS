import { z } from "zod"
import { dateTimeSchema, optionalDateTimeSchema } from "./dates"

// ── Budget ──────────────────────────────────────────────────────────────

function supportedCurrency(code: string) {
  try {
    return Intl.supportedValuesOf("currency").includes(code)
  } catch {
    return /^[A-Z]{3}$/.test(code)
  }
}

export const currencySchema = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Currency must be a three-letter ISO code").refine(supportedCurrency, "Currency must be a supported ISO 4217 code")

export const budgetSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required").max(36),
  totalAmount: z.coerce.number().min(0, "Amount must be positive"),
  currency: currencySchema.default("INR"),
  notes: z.string().trim().max(1000).optional(),
})

export type BudgetInput = z.infer<typeof budgetSchema>

// ── Budget Installment ──────────────────────────────────────────────────

export const installmentSchema = z.object({
  budgetId: z.string().trim().min(1, "Budget is required").max(36),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  dueDate: dateTimeSchema,
  notes: z.string().trim().max(500).optional(),
})

export const installmentUpdateSchema = installmentSchema.partial().extend({
  status: z.enum(["pending", "paid", "overdue"]).optional(),
  paidDate: optionalDateTimeSchema,
})

export type InstallmentInput = z.infer<typeof installmentSchema>
