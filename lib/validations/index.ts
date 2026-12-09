// Central export for all validation schemas

// Auth
export { signupSchema, loginSchema, nameSchema, emailSchema, passwordSchema, passwordPairSchema, type SignupInput, type LoginInput } from "./auth"

// Client
export { clientSchema, clientUserSchema } from "./client"

// Project & Milestone
export {
  projectSchema,
  milestoneSchema,
  milestoneStatusSchema,
} from "./project"

// Task, Comment, TimeLog
export {
  taskSchema,
  taskStatusSchema,
  taskCommentSchema,
  taskDependencySchema,
  timeLogSchema,
} from "./task"

// Expense
export { expenseSchema } from "./expense"

// Quotation
export {
  quotationSchema,
  quotationStatusSchema,
  quotationItemSchema,
} from "./quote"

// Invoice & Payment
export {
  invoiceItemSchema,
  createInvoiceSchema,
  updateInvoiceSchema,
  paymentSchema,
} from "./invoice"

// Service, Deliverable & Case Study
export {
  serviceSchema,
  deliverableSchema,
  caseStudySchema,
} from "./service"

// Budget & Installment
export {
  budgetSchema,
  installmentSchema,
  installmentUpdateSchema,
} from "./budget"

// Document & Document Link
export { documentLinkSchema } from "./document"

// Workspace profile & credit notes
export { workspaceProfileSchema, creditNoteSchema, type WorkspaceProfileInput, type CreditNoteInput } from "./settings"

// Templates (invoice / quotation / contract)
export { templateSchema, templateUpdateSchema, templateKindSchema, type TemplateInput, type TemplateUpdateInput } from "./template"

// Shared field primitives
export { quantitySchema, unitPriceSchema, taxRateSchema, discountSchema, positiveMoneySchema, documentItemSchema, invoiceStatusSchema, prioritySchema } from "./fields"

// Server-side helpers
export { parseInput, assertInput, assertUpdate, firstIssue } from "./validate"
export { idSchema, uuidSchema, refId, optionalRefId } from "./id"
export { dateTimeSchema, optionalDateTimeSchema, isValidDateTime } from "./dates"
