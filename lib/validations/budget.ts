import { z } from "zod"
import { refId } from "./id"
import { dateTimeSchema, optionalDateTimeSchema } from "./dates"
import { positiveMoneySchema } from "./fields"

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
  projectId: refId("Project is required"),
  totalAmount: z.coerce.number().min(0, "Amount must be positive"),
  currency: currencySchema.default("INR"),
  notes: z.string().trim().max(1000).optional(),
})

export type BudgetInput = z.infer<typeof budgetSchema>

// ── Budget Installment ──────────────────────────────────────────────────

export const installmentSchema = z.object({
  budgetId: refId("Budget is required"),
  amount: positiveMoneySchema,
  dueDate: dateTimeSchema,
  notes: z.string().trim().max(500).optional(),
})

export const installmentUpdateSchema = installmentSchema.partial().extend({
  status: z.enum(["pending", "paid", "overdue"]).optional(),
  paidDate: optionalDateTimeSchema,
})

export type InstallmentInput = z.infer<typeof installmentSchema>
