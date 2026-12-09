import { z } from "zod"
import { refId, optionalRefId } from "./id"
import { optionalDateTimeSchema } from "./dates"

// ── Expense ─────────────────────────────────────────────────────────────

export const expenseSchema = z.object({
  projectId: refId("Project is required"),
  taskId: optionalRefId(),
  category: z.enum(["travel", "software", "hardware", "contractor", "marketing", "office", "other"]),
  amount: z.coerce.number().min(0.01, "Amount must be greater than 0"),
  gstAmount: z.coerce.number().finite().min(0, "GST amount cannot be negative").optional(),
  description: z.string().trim().max(500).optional(),
  receiptFileId: optionalRefId(),
  expenseDate: optionalDateTimeSchema,
})

