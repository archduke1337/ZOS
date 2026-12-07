import { z } from "zod"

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
  projectId: z.string().min(1, "Project is required"),
  totalAmount: z.coerce.number().min(0, "Amount must be positive"),
  currency: currencySchema.default("INR"),
  notes: z.string().optional(),
})

export type BudgetInput = z.infer<typeof budgetSchema>

// ── Budget Installment ──────────────────────────────────────────────────

export const installmentSchema = z.object({
  budgetId: z.string().min(1, "Budget is required"),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  dueDate: z.string().min(1, "Due date is required"),
  notes: z.string().optional(),
})

export const installmentUpdateSchema = installmentSchema.partial().extend({
  status: z.enum(["pending", "paid", "overdue"]).optional(),
  paidDate: z.string().optional(),
})

export type InstallmentInput = z.infer<typeof installmentSchema>
