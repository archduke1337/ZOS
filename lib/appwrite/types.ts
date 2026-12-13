import type { Models } from "node-appwrite";

// ============================================================================
// Enum Types (matching schema.ts enum elements)
// ============================================================================

// Client Management
export type ClientStatus = "active" | "inactive" | "lead";
export type ClientUserRole = "owner" | "contact" | "viewer";

// Project & Team
export type ProjectStatus =
  | "draft"
  | "active"
  | "on_hold"
  | "completed"
  | "cancelled";
export type ProjectPriority = "low" | "medium" | "high" | "urgent";
export type MilestoneStatus = "pending" | "in_progress" | "completed";

// Tasks
export type TaskStatus =
  | "backlog"
  | "todo"
  | "in_progress"
  | "in_review"
  | "done"
  | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskDependencyType = "blocks" | "blocked_by" | "related";

// Financials
export type BudgetInstallmentStatus = "pending" | "paid" | "overdue";
export type ExpenseCategory =
  | "travel"
  | "software"
  | "hardware"
  | "contractor"
  | "marketing"
  | "office"
  | "other";
export type QuotationStatus =
  | "draft"
  | "sent"
  | "accepted"
  | "rejected"
  | "expired";
export type InvoiceStatus =
  | "draft"
  | "sent"
  | "paid"
  | "partially_paid"
  | "overdue"
  | "cancelled";
export type PaymentMethod =
  | "bank_transfer"
  | "upi"
  | "cash"
  | "cheque"
  | "card"
  | "other";

// Documents
export type DocumentEntityType =
  | "project"
  | "task"
  | "client"
  | "case_study"
  | "invoice"
  | "quotation";

// Case Studies
export type CaseStudyStatus = "draft" | "published";

// Activities
export type ActivityAction =
  | "created"
  | "updated"
  | "deleted"
  | "status_changed"
  | "assigned"
  | "commented"
  | "logged_time"
  | "uploaded";
export type ActivityTargetType =
  | "project"
  | "task"
  | "client"
  | "quotation"
  | "invoice"
  | "expense"
  | "document"
  | "time_log"
  | "team"
  | "milestone"
  | "case_study"
  | "budget"
  | "service"
  | "deliverable"
  | "role"
  | "template"
  | "contract";

// ============================================================================
// 1. IDENTITY & ACCESS MANAGEMENT
// ============================================================================

export interface Role extends Models.Row {
  name: string;
  description: string | null;
  permissions: string[];
  // Reverse relationship
  userRoles?: string[];
}

export interface UserRole extends Models.Row {
  userId: string;
  // Relationship FK
  role: string; // ID of related Role
  // Reverse: none from this side
}

// ============================================================================
// 2. CLIENT MANAGEMENT
// ============================================================================

export interface Client extends Models.Row {
  name: string;
  industry: string | null;
  description: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  state: string | null;
  gstin: string | null;
  status: ClientStatus;
  leadStage: string | null;
  createdBy: string | null;
  // Reverse relationships
  clientUsers?: string[];
  projects?: string[];
  quotations?: string[];
  invoices?: string[];
}

export interface ClientUser extends Models.Row {
  userId: string;
  role: ClientUserRole;
  // Relationship FK
  client: string; // ID of related Client
}

// ============================================================================
// 3. PROJECT ORCHESTRATION
// ============================================================================

export interface Project extends Models.Row {
  name: string;
  description: string | null;
  internalNotes: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  archivedAt: string | null;
  createdBy: string | null;
  // Relationship FK
  client: string | null; // ID of related Client (setNull on delete)
  // Reverse relationships
  milestones?: string[];
  budgets?: string[];
}

export interface Milestone extends Models.Row {
  name: string;
  description: string | null;
  status: MilestoneStatus;
  dueDate: string | null;
  sortOrder: number;
  clientApprovedAt: string | null;
  clientApprovedBy: string | null;
  // Relationship FK
  project: string; // ID of related Project
}

// ============================================================================
// 4. TASK MANAGEMENT & TIME TRACKING
// ============================================================================

export interface Task extends Models.Row {
  projectId: string;
  milestoneId: string | null;
  name: string;
  description: string | null;
  assigneeId: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  startDate: string | null;
  estimatedHours: number | null;
  sortOrder: number;
}

export interface TaskDependency extends Models.Row {
  taskId: string;
  dependsOnTaskId: string;
  type: TaskDependencyType;
}

export interface TaskComment extends Models.Row {
  taskId: string;
  userId: string;
  userName: string;
  content: string;
}

export interface ClientComment extends Models.Row {
  projectId: string;
  clientId: string;
  userId: string;
  userName: string;
  authorType: "client" | "staff";
  body: string;
}

export interface TimeLog extends Models.Row {
  taskId: string;
  userId: string;
  userName: string;
  hours: number;
  description: string | null;
  logDate: string;
  billable: boolean | null;
}

// ============================================================================
// 5. FINANCIALS & BILLING
// ============================================================================

export interface Budget extends Models.Row {
  totalAmount: number;
  currency: string;
  notes: string | null;
  version: number | null;
  // Relationship FK
  project: string; // ID of related Project
  // Reverse relationship
  installments?: string[];
}

export interface BudgetInstallment extends Models.Row {
  amount: number;
  dueDate: string;
  status: BudgetInstallmentStatus;
  paidDate: string | null;
  notes: string | null;
  // Relationship FK
  budget: string; // ID of related Budget
}

export interface Expense extends Models.Row {
  projectId: string;
  taskId: string | null;
  category: ExpenseCategory;
  amount: number;
  gstAmount: number | null;
  description: string | null;
  addedBy: string;
  receiptFileId: string | null;
  expenseDate: string | null;
}

export interface Quotation extends Models.Row {
  projectId: string | null;
  quotationNumber: string;
  status: QuotationStatus;
  subtotal: number;
  taxRate: number | null;
  taxAmount: number | null;
  discount: number | null;
  total: number;
  validUntil: string | null;
  notes: string | null;
  internalNotes: string | null;
  createdBy: string | null;
  // Relationship FK
  client: string | null; // ID of related Client
  // Reverse relationship
  items?: string[];
}

export interface QuotationItem extends Models.Row {
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  sortOrder: number;
  // Relationship FK
  quotation: string; // ID of related Quotation
}

export interface Invoice extends Models.Row {
  projectId: string | null;
  quotationId: string | null;
  installmentId: string | null;
  invoiceNumber: string;
  status: InvoiceStatus;
  subtotal: number;
  taxRate: number | null;
  taxAmount: number | null;
  cgstAmount: number | null;
  sgstAmount: number | null;
  igstAmount: number | null;
  discount: number | null;
  total: number;
  currency: string | null;
  issueDate: string;
  dueDate: string;
  notes: string | null;
  internalNotes: string | null;
  createdBy: string | null;
  version: number | null;
  // Relationship FK
  client: string | null; // ID of related Client
  // Reverse relationships
  items?: string[];
  payments?: string[];
}

export interface InvoiceItem extends Models.Row {
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  sortOrder: number;
  // Relationship FK
  invoice: string; // ID of related Invoice
}

export interface InvoicePayment extends Models.Row {
  amount: number;
  tdsAmount: number | null;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  reference: string | null;
  notes: string | null;
  idempotencyKey: string | null;
  gatewayReference: string | null;
  // Relationship FK
  invoice: string; // ID of related Invoice
}

export interface PaymentLink extends Models.Row {
  invoiceId: string;
  provider: string;
  referenceId: string;
  amount: number;
  status: "active" | "paid" | "cancelled" | "expired";
  channel: string | null;
  expiresAt: string | null;
  url: string | null;
}

export type TemplateKind = "invoice" | "quotation" | "contract";

export interface DocumentTemplate extends Models.Row {
  kind: TemplateKind;
  name: string;
  description: string | null;
  body: string;
}

export interface GatewayEvent extends Models.Row {
  eventType: string;
  invoiceId: string | null;
  providerPaymentId: string | null;
  amountCents: number | null;
  reason: string | null;
}

export type ContractStatus = "draft" | "sent" | "accepted" | "declined";

export interface Contract extends Models.Row {
  templateId: string | null;
  clientId: string;
  title: string;
  body: string;
  status: ContractStatus;
  amount: number | null;
  sentAt: string | null;
  createdBy: string | null;
}

export interface ContractAcceptance extends Models.Row {
  contractId: string;
  clientId: string;
  userId: string;
  signerName: string;
  signerDesignation: string | null;
  signerCompany: string | null;
  signerEmail: string;
  signerPhone: string | null;
  signatureText: string;
  ipAddress: string | null;
  userAgent: string | null;
  bodyHash: string;
  acceptedAt: string;
  signedCopyDocumentId: string | null;
}

export interface TermsAcceptance extends Models.Row {
  clientId: string;
  userId: string;
  userEmail: string;
  termsVersion: string;
  ipAddress: string | null;
  userAgent: string | null;
  acceptedAt: string;
}

export interface WorkspaceProfile extends Models.Row {
  legalName: string | null;
  gstin: string | null;
  state: string | null;
  address: string | null;
  email: string | null;
  phone: string | null;
  bankName: string | null;
  accountName: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  pan: string | null;
}

export interface CreditNote extends Models.Row {
  invoiceId: string;
  amount: number;
  reason: string | null;
  notes: string | null;
  createdBy: string | null;
  idempotencyKey: string | null;
}

export interface RecurringInvoice extends Models.Row {
  clientId: string;
  projectId: string | null;
  description: string | null;
  amount: number;
  intervalMonths: number;
  nextDate: string;
  active: boolean;
  notes: string | null;
}

export interface RecurringExpense extends Models.Row {
  projectId: string;
  category: string;
  amount: number;
  description: string | null;
  intervalMonths: number;
  nextDate: string;
  active: boolean;
}

// ============================================================================
// 6. DOCUMENT MANAGEMENT
// ============================================================================

export interface Document extends Models.Row {
  name: string;
  fileId: string;
  bucketId: string;
  contentHash: string | null;
  versionOf: string | null;
  mimeType: string | null;
  size: number | null;
  uploadedBy: string | null;
  // Reverse relationship
  links?: string[];
}

export interface DocumentLink extends Models.Row {
  entityType: DocumentEntityType;
  entityId: string;
  // Relationship FK
  document: string; // ID of related Document
}

// ============================================================================
// 7. CATALOG & PORTFOLIO
// ============================================================================

export interface Service extends Models.Row {
  name: string;
  description: string | null;
  category: string | null;
  defaultPrice: number | null;
  isActive: boolean;
  // Reverse relationship
  deliverables?: string[];
}

export interface Deliverable extends Models.Row {
  name: string;
  description: string | null;
  estimatedHours: number | null;
  // Relationship FK
  service: string; // ID of related Service
}

export interface CaseStudy extends Models.Row {
  projectId: string | null;
  title: string;
  description: string | null;
  industry: string | null;
  liveUrl: string | null;
  featuredImageId: string | null;
  status: CaseStudyStatus;
  publishedAt: string | null;
}

// ============================================================================
// 8. SYSTEM
// ============================================================================

export interface Activity extends Models.Row {
  userId: string;
  userName: string;
  action: ActivityAction;
  target: string;
  targetType: ActivityTargetType;
  targetId: string | null;
  projectId: string | null;
  details: string | null;
}

// ============================================================================
// Utility Types
// ============================================================================

