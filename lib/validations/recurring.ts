import { z } from "zod"
import { optionalRefId, refId } from "./id"
import { positiveMoneySchema } from "./fields"
import { dateTimeSchema } from "./dates"

const intervalMonthsSchema = z.coerce.number().int().min(1).max(12).default(1)

export const recurringInvoiceSchema = z.object({
  clientId: refId("Client is required"),
  projectId: optionalRefId(),
  description: z.string().trim().max(500).optional(),
  amount: positiveMoneySchema,
  intervalMonths: intervalMonthsSchema,
  nextDate: dateTimeSchema,
  active: z.boolean().optional().default(true),
  notes: z.string().trim().max(2000).optional(),
})

export const recurringInvoiceUpdateSchema = recurringInvoiceSchema.partial()

export const recurringExpenseSchema = z.object({
  projectId: refId("Project is required"),
  category: z.string().trim().min(1, "Category is required").max(100),
  amount: positiveMoneySchema,
  description: z.string().trim().max(500).optional(),
  intervalMonths: intervalMonthsSchema,
  nextDate: dateTimeSchema,
  active: z.boolean().optional().default(true),
})

export const recurringExpenseUpdateSchema = recurringExpenseSchema.partial()

export type RecurringInvoiceInput = z.infer<typeof recurringInvoiceSchema>
export type RecurringExpenseInput = z.infer<typeof recurringExpenseSchema>
