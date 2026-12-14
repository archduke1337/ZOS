import { z } from "zod"
import { refId } from "./id"
import { dateTimeSchema, optionalDateTimeSchema } from "./dates"
import { positiveMoneySchema } from "./fields"

// ── Budget ──────────────────────────────────────────────────────────────

export const budgetSchema = z.object({
  projectId: refId("Project is required"),
  totalAmount: z.coerce.number().min(0, "Amount must be positive"),
  notes: z.string().trim().max(1000).optional(),
})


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

