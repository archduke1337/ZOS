import type { Models } from "appwrite";

// ============================================================================
// Enum Types (matching schema.ts enum elements)
// ============================================================================

// Identity & Access
export type RolePermission = string;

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
export type TeamMemberRole = "lead" | "member" | "observer";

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
  | "role";

// ============================================================================
// 1. IDENTITY & ACCESS MANAGEMENT
// ============================================================================

export interface Role extends Models.Document {
  name: string;
  description: string | null;
  permissions: string[];
  // Reverse relationship
  userRoles?: string[];
}

export interface UserRole extends Models.Document {
  userId: string;
  // Relationship FK
  role: string; // ID of related Role
  // Reverse: none from this side
}

// ============================================================================
// 2. CLIENT MANAGEMENT
// ============================================================================

export interface Client extends Models.Document {
  name: string;
  industry: string | null;
  description: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  address: string | null;
  status: ClientStatus;
  createdBy: string | null;
  // Reverse relationships
  clientUsers?: string[];
  projects?: string[];
  quotations?: string[];
  invoices?: string[];
}

export interface ClientUser extends Models.Document {
  userId: string;
  role: ClientUserRole;
  // Relationship FK
  client: string; // ID of related Client
}

// ============================================================================
// 3. PROJECT & TEAM ORCHESTRATION
// ============================================================================

export interface Project extends Models.Document {
  name: string;
  description: string | null;
  status: ProjectStatus;
  priority: ProjectPriority;
  startDate: string | null;
  expectedEndDate: string | null;
  actualEndDate: string | null;
  createdBy: string | null;
  // Relationship FK
  client: string | null; // ID of related Client (setNull on delete)
  // Reverse relationships
  milestones?: string[];
  teams?: string[];
  budgets?: string[];
}

export interface Milestone extends Models.Document {
  name: string;
  description: string | null;
  status: MilestoneStatus;
  dueDate: string | null;
  sortOrder: number;
  // Relationship FK
  project: string; // ID of related Project
}

export interface Team extends Models.Document {
  name: string;
  description: string | null;
  // Relationship FK
  project: string; // ID of related Project
  // Reverse relationship
  members?: string[];
}

export interface TeamMember extends Models.Document {
  userId: string;
  userName: string | null;
  userEmail: string | null;
  role: TeamMemberRole;
  joinedAt: string | null;
  // Relationship FK
  team: string; // ID of related Team
}

// ============================================================================
// 4. TASK MANAGEMENT & TIME TRACKING
// ============================================================================

export interface Task extends Models.Document {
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

export interface TaskDependency extends Models.Document {
  taskId: string;
  dependsOnTaskId: string;
  type: TaskDependencyType;
}

export interface TaskComment extends Models.Document {
  taskId: string;
  userId: string;
  userName: string;
  content: string;
}

export interface TimeLog extends Models.Document {
  taskId: string;
  userId: string;
  userName: string;
  hours: number;
  description: string | null;
  logDate: string;
}

// ============================================================================
// 5. FINANCIALS & BILLING
// ============================================================================

export interface Budget extends Models.Document {
  totalAmount: number;
  currency: string;
  notes: string | null;
  // Relationship FK
  project: string; // ID of related Project
  // Reverse relationship
  installments?: string[];
}

export interface BudgetInstallment extends Models.Document {
  amount: number;
  dueDate: string;
  status: BudgetInstallmentStatus;
  paidDate: string | null;
  notes: string | null;
  // Relationship FK
  budget: string; // ID of related Budget
}

export interface Expense extends Models.Document {
  projectId: string;
  taskId: string | null;
  category: ExpenseCategory;
  amount: number;
  description: string | null;
  addedBy: string;
  receiptFileId: string | null;
  expenseDate: string | null;
}

export interface Quotation extends Models.Document {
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
  createdBy: string | null;
  // Relationship FK
  client: string | null; // ID of related Client
  // Reverse relationship
  items?: string[];
}

export interface QuotationItem extends Models.Document {
  serviceId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  sortOrder: number;
  // Relationship FK
  quotation: string; // ID of related Quotation
}

export interface Invoice extends Models.Document {
  projectId: string | null;
  quotationId: string | null;
  installmentId: string | null;
  invoiceNumber: string;
  status: InvoiceStatus;
  subtotal: number;
  taxRate: number | null;
  taxAmount: number | null;
  discount: number | null;
  total: number;
  issueDate: string;
  dueDate: string;
  notes: string | null;
  upiId: string | null;
  createdBy: string | null;
  // Relationship FK
  client: string | null; // ID of related Client
  // Reverse relationships
  items?: string[];
  payments?: string[];
}

export interface InvoiceItem extends Models.Document {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
  sortOrder: number;
  // Relationship FK
  invoice: string; // ID of related Invoice
}

export interface InvoicePayment extends Models.Document {
  amount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  reference: string | null;
  notes: string | null;
  // Relationship FK
  invoice: string; // ID of related Invoice
}

// ============================================================================
// 6. DOCUMENT MANAGEMENT
// ============================================================================

export interface Document extends Models.Document {
  name: string;
  fileId: string;
  bucketId: string;
  mimeType: string | null;
  size: number | null;
  uploadedBy: string | null;
  // Reverse relationship
  links?: string[];
}

export interface DocumentLink extends Models.Document {
  entityType: DocumentEntityType;
  entityId: string;
  // Relationship FK
  document: string; // ID of related Document
}

// ============================================================================
// 7. CATALOG & PORTFOLIO
// ============================================================================

export interface Service extends Models.Document {
  name: string;
  description: string | null;
  category: string | null;
  defaultPrice: number | null;
  isActive: boolean;
  // Reverse relationship
  deliverables?: string[];
}

export interface Deliverable extends Models.Document {
  name: string;
  description: string | null;
  estimatedHours: number | null;
  // Relationship FK
  service: string; // ID of related Service
}

export interface CaseStudy extends Models.Document {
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

export interface Activity extends Models.Document {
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

/** Appwrite user from the Auth system */
export interface AppwriteUser {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  name: string;
  email: string;
  phone: string;
  status: boolean;
  labels: string[];
  prefs: Record<string, unknown>;
}

/** User with their role and team info */
export interface UserWithRole {
  user: AppwriteUser;
  role: Role | null;
  teamMemberships: TeamMember[];
}

/** Expanded project with loaded relationships */
export interface ProjectExpanded extends Omit<Project, "client" | "milestones" | "teams" | "budgets"> {
  client: Client | null;
  milestones: Milestone[];
  teams: Team[];
  budgets: Budget[];
}

/** Expanded invoice with loaded relationships */
export interface InvoiceExpanded extends Omit<Invoice, "client" | "items" | "payments"> {
  client: Client | null;
  items: InvoiceItem[];
  payments: InvoicePayment[];
}

/** Expanded quotation with loaded relationships */
export interface QuotationExpanded extends Omit<Quotation, "client" | "items"> {
  client: Client | null;
  items: QuotationItem[];
}
