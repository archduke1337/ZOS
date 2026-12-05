import { z } from "zod"

// ── Budget ──────────────────────────────────────────────────────────────

export const budgetSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  totalAmount: z.coerce.number().min(0, "Amount must be positive"),
  currency: z.string().default("INR"),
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
