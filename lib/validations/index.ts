// Central export for all validation schemas
import { z } from "zod"

// Auth
export { signupSchema, loginSchema, nameSchema, emailSchema, passwordSchema, type SignupInput, type LoginInput } from "./auth"

// Client
export { clientSchema, clientUserSchema, type ClientInput, type ClientUserInput } from "./client"

// Project & Milestone
export {
  projectSchema,
  milestoneSchema,
  milestoneStatusSchema,
  type ProjectInput,
  type MilestoneInput,
} from "./project"

// Task, Comment, TimeLog
export {
  taskSchema,
  taskStatusSchema,
  taskCommentSchema,
  taskDependencySchema,
  timeLogSchema,
  type TaskInput,
  type TaskCommentInput,
  type TaskDependencyInput,
  type TimeLogInput,
} from "./task"

// Expense
export { expenseSchema, type ExpenseInput } from "./expense"

// Quotation
export {
  quotationSchema,
  quotationStatusSchema,
  quotationItemSchema,
  type QuotationInput,
  type QuotationItemInput,
} from "./quote"

// Invoice & Payment
export {
  invoiceItemSchema,
  createInvoiceSchema,
  updateInvoiceSchema,
  paymentSchema,
  type InvoiceItemInput,
  type CreateInvoiceInput,
  type UpdateInvoiceInput,
  type PaymentInput,
} from "./invoice"

// Team
export { teamSchema, teamMemberSchema, type TeamInput, type TeamMemberInput } from "./team"

// Service, Deliverable & Case Study
export {
  serviceSchema,
  deliverableSchema,
  caseStudySchema,
  type ServiceInput,
  type DeliverableInput,
  type CaseStudyInput,
} from "./service"

// Budget & Installment
export {
  budgetSchema,
  installmentSchema,
  installmentUpdateSchema,
  type BudgetInput,
  type InstallmentInput,
} from "./budget"

// Document & Document Link
export {
  documentLinkSchema,
  type DocumentLinkInput,
} from "./document"

// Server-side helpers
export { parseInput, assertInput, assertUpdate } from "./validate"
export { idSchema, uuidSchema } from "./id"
export { dateTimeSchema, optionalDateTimeSchema, isValidDateTime } from "./dates"

// Utility
export function validateFormData<T extends z.ZodSchema>(
  schema: T,
  formData: FormData,
): { success: true; data: z.infer<T> } | { success: false; errors: Record<string, string> } {
  const data: Record<string, unknown> = {}

  formData.forEach((value, key) => {
    if (data[key]) {
      if (Array.isArray(data[key])) {
        (data[key] as unknown[]).push(value)
      } else {
        data[key] = [data[key], value]
      }
    } else {
      data[key] = value
    }
  })

  const result = schema.safeParse(data)
  if (result.success) {
    return { success: true, data: result.data }
  }

  const errors: Record<string, string> = {}
  result.error.issues.forEach((err) => {
    const key = err.path.join(".")
    if (!errors[key]) errors[key] = err.message
  })
  return { success: false, errors }
}
