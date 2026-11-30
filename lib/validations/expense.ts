import { z } from "zod"

// ── Expense ─────────────────────────────────────────────────────────────

export const expenseSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  taskId: z.string().optional(),
  category: z.enum(["travel", "software", "hardware", "contractor", "marketing", "office", "other"]),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  description: z.string().optional(),
  receiptFileId: z.string().optional(),
  expenseDate: z.string().optional(),
})

export type ExpenseInput = z.infer<typeof expenseSchema>
