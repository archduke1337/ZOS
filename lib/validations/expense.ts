import { z } from "zod"
import { optionalDateTimeSchema } from "./dates"

// ── Expense ─────────────────────────────────────────────────────────────

export const expenseSchema = z.object({
  projectId: z.string().trim().min(1, "Project is required").max(36),
  taskId: z.string().trim().max(36).optional(),
  category: z.enum(["travel", "software", "hardware", "contractor", "marketing", "office", "other"]),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  description: z.string().trim().max(500).optional(),
  receiptFileId: z.string().trim().max(36).optional(),
  expenseDate: optionalDateTimeSchema,
})

export type ExpenseInput = z.infer<typeof expenseSchema>
