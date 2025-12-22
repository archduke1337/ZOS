import { z } from "zod"

export const expenseSchema = z.object({
  projectId: z.string().min(1, "Project is required"),
  category: z.string().min(1, "Category is required"),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  receiptId: z.string().optional(),
})

export type ExpenseFormData = z.infer<typeof expenseSchema>
