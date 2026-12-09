// Central export for all validation schemas

// Auth
export { signupSchema, loginSchema, nameSchema, emailSchema, passwordSchema, passwordPairSchema, type SignupInput, type LoginInput } from "./auth"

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

// Shared field primitives
export { quantitySchema, unitPriceSchema, taxRateSchema, discountSchema, positiveMoneySchema, documentItemSchema, invoiceStatusSchema, prioritySchema } from "./fields"

// Server-side helpers
export { parseInput, assertInput, assertUpdate, firstIssue } from "./validate"
export { idSchema, uuidSchema, refId, optionalRefId } from "./id"
export { dateTimeSchema, optionalDateTimeSchema, isValidDateTime } from "./dates"
