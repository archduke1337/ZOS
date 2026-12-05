import { organizationsTable, slotsTable } from "../workspaces/resources";

/**
 * AMS Database Schema Definition
 * ===============================
 * Single source of truth for the complete Appwrite database structure.
 *
 * Modules:
 * 1. Identity & Access Management  (roles, user_roles)
 * 2. Client Management             (clients, client_users)
 * 3. Project & Team Orchestration   (projects, milestones, teams, team_members)
 * 4. Task Management & Time Tracking(tasks, task_dependencies, task_comments, time_logs)
 * 5. Financials & Billing           (budgets, budget_installments, expenses,
 *                                    quotations, quotation_items,
 *                                    invoices, invoice_items, invoice_payments)
 * 6. Document Management            (documents, document_links)
 * 7. Catalog & Portfolio            (services, deliverables, case_studies)
 * 8. System                         (activities)
 */

// ============================================================================
// Schema type definitions
// ============================================================================

export type AttrType =
  | "string"
  | "integer"
  | "float"
  | "boolean"
  | "datetime"
  | "email"
  | "url"
  | "enum"
;

export interface AttrDef {
  key: string;
  type: AttrType;
  required: boolean;
  size?: number;
  elements?: string[];
  defaultValue?: unknown;
  array?: boolean;
  min?: number;
  max?: number;
}

export interface RelDef {
  from: string;
  to: string;
  type: "oneToOne" | "oneToMany" | "manyToOne" | "manyToMany";
  twoWay: boolean;
  key: string;
  twoWayKey: string;
  onDelete: "cascade" | "setNull" | "restrict";
}

export interface IdxDef {
  collection: string;
  key: string;
  type: "key" | "fulltext" | "unique";
  attributes: string[];
  orders?: string[];
}

export interface CollDef {
  id: string;
  name: string;
  attributes: AttrDef[];
}

// ============================================================================
// 1. IDENTITY & ACCESS MANAGEMENT
// ============================================================================

const roles: CollDef = {
  id: "roles",
  name: "Roles",
  attributes: [
    { key: "name", type: "string", size: 50, required: true },
    { key: "description", type: "string", size: 500, required: false },
    { key: "permissions", type: "string", size: 100, required: false, array: true },
  ],
};

const userRoles: CollDef = {
  id: "user_roles",
  name: "User Roles",
  attributes: [
    { key: "userId", type: "string", size: 36, required: true },
    // 'role' is a relationship → roles
  ],
};

// ============================================================================
// 2. CLIENT MANAGEMENT
// ============================================================================

const clients: CollDef = {
  id: "clients",
  name: "Clients",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "industry", type: "string", size: 100, required: false },
    { key: "description", type: "string", size: 10000, required: false },
    { key: "email", type: "email", required: false },
    { key: "phone", type: "string", size: 20, required: false },
    { key: "website", type: "url", required: false },
    { key: "address", type: "string", size: 500, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["active", "inactive", "lead"],
      required: true,
      defaultValue: "active",
    },
    { key: "createdBy", type: "string", size: 36, required: false },
  ],
};

const clientUsers: CollDef = {
  id: "client_users",
  name: "Client Users",
  attributes: [
    { key: "userId", type: "string", size: 36, required: true },
    {
      key: "role",
      type: "enum",
      elements: ["owner", "contact", "viewer"],
      required: true,
      defaultValue: "contact",
    },
    // 'client' is a relationship → clients
  ],
};

// ============================================================================
// 3. PROJECT & TEAM ORCHESTRATION
// ============================================================================

const projects: CollDef = {
  id: "projects",
  name: "Projects",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 10000, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["draft", "active", "on_hold", "completed", "cancelled"],
      required: true,
      defaultValue: "draft",
    },
    {
      key: "priority",
      type: "enum",
      elements: ["low", "medium", "high", "urgent"],
      required: true,
      defaultValue: "medium",
    },
    { key: "startDate", type: "datetime", required: false },
    { key: "expectedEndDate", type: "datetime", required: false },
    { key: "actualEndDate", type: "datetime", required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
    // 'client' is a relationship → clients
  ],
};

const milestones: CollDef = {
  id: "milestones",
  name: "Milestones",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 1000, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["pending", "in_progress", "completed"],
      required: true,
      defaultValue: "pending",
    },
    { key: "dueDate", type: "datetime", required: false },
    { key: "sortOrder", type: "integer", required: false, defaultValue: 0, min: 0 },
    // 'project' is a relationship → projects
  ],
};

const teams: CollDef = {
  id: "teams",
  name: "Teams",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 500, required: false },
    // 'project' is a relationship → projects
  ],
};

const teamMembers: CollDef = {
  id: "team_members",
  name: "Team Members",
  attributes: [
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userName", type: "string", size: 200, required: false },
    { key: "userEmail", type: "email", required: false },
    {
      key: "role",
      type: "enum",
      elements: ["lead", "member", "observer"],
      required: true,
      defaultValue: "member",
    },
    { key: "joinedAt", type: "datetime", required: false },
    // 'team' is a relationship → teams
  ],
};

// ============================================================================
// 4. TASK MANAGEMENT & TIME TRACKING
// ============================================================================

const tasks: CollDef = {
  id: "tasks",
  name: "Tasks",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: true },
    { key: "milestoneId", type: "string", size: 36, required: false },
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 10000, required: false },
    { key: "assigneeId", type: "string", size: 36, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["backlog", "todo", "in_progress", "in_review", "done", "cancelled"],
      required: true,
      defaultValue: "todo",
    },
    {
      key: "priority",
      type: "enum",
      elements: ["low", "medium", "high", "urgent"],
      required: true,
      defaultValue: "medium",
    },
    { key: "dueDate", type: "datetime", required: false },
    { key: "startDate", type: "datetime", required: false },
    { key: "estimatedHours", type: "float", required: false, min: 0 },
    { key: "sortOrder", type: "integer", required: false, defaultValue: 0, min: 0 },
  ],
};

const taskDependencies: CollDef = {
  id: "task_dependencies",
  name: "Task Dependencies",
  attributes: [
    { key: "taskId", type: "string", size: 36, required: true },
    { key: "dependsOnTaskId", type: "string", size: 36, required: true },
    {
      key: "type",
      type: "enum",
      elements: ["blocks", "blocked_by", "related"],
      required: true,
      defaultValue: "blocks",
    },
  ],
};

const taskComments: CollDef = {
  id: "task_comments",
  name: "Task Comments",
  attributes: [
    { key: "taskId", type: "string", size: 36, required: true },
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userName", type: "string", size: 200, required: true },
    { key: "content", type: "string", size: 10000, required: true },
  ],
};

const timeLogs: CollDef = {
  id: "time_logs",
  name: "Time Logs",
  attributes: [
    { key: "taskId", type: "string", size: 36, required: true },
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userName", type: "string", size: 200, required: true },
    { key: "hours", type: "float", required: true, min: 0 },
    { key: "description", type: "string", size: 500, required: false },
    { key: "logDate", type: "datetime", required: true },
  ],
};

// ============================================================================
// 5. FINANCIALS & BILLING
// ============================================================================

const budgets: CollDef = {
  id: "budgets",
  name: "Budgets",
  attributes: [
    { key: "totalAmount", type: "float", required: true, min: 0 },
    { key: "currency", type: "string", size: 3, required: false, defaultValue: "INR" },
    { key: "notes", type: "string", size: 1000, required: false },
    // 'project' is a relationship → projects
  ],
};

const budgetInstallments: CollDef = {
  id: "budget_installments",
  name: "Budget Installments",
  attributes: [
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "dueDate", type: "datetime", required: true },
    {
      key: "status",
      type: "enum",
      elements: ["pending", "paid", "overdue"],
      required: true,
      defaultValue: "pending",
    },
    { key: "paidDate", type: "datetime", required: false },
    { key: "notes", type: "string", size: 500, required: false },
    // 'budget' is a relationship → budgets
  ],
};

const expenses: CollDef = {
  id: "expenses",
  name: "Expenses",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: true },
    { key: "taskId", type: "string", size: 36, required: false },
    {
      key: "category",
      type: "enum",
      elements: ["travel", "software", "hardware", "contractor", "marketing", "office", "other"],
      required: true,
    },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "description", type: "string", size: 500, required: false },
    { key: "addedBy", type: "string", size: 36, required: true },
    { key: "receiptFileId", type: "string", size: 36, required: false },
    { key: "expenseDate", type: "datetime", required: false },
  ],
};

const quotations: CollDef = {
  id: "quotations",
  name: "Quotations",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "quotationNumber", type: "string", size: 50, required: true },
    {
      key: "status",
      type: "enum",
      elements: ["draft", "sent", "accepted", "rejected", "expired"],
      required: true,
      defaultValue: "draft",
    },
    { key: "subtotal", type: "float", required: true, min: 0 },
    { key: "taxRate", type: "float", required: false, defaultValue: 18, min: 0, max: 100 },
    { key: "taxAmount", type: "float", required: false, min: 0 },
    { key: "discount", type: "float", required: false, defaultValue: 0, min: 0 },
    { key: "total", type: "float", required: true, min: 0 },
    { key: "validUntil", type: "datetime", required: false },
    { key: "notes", type: "string", size: 10000, required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
    // 'client' is a relationship → clients
  ],
};

const quotationItems: CollDef = {
  id: "quotation_items",
  name: "Quotation Items",
  attributes: [
    { key: "serviceId", type: "string", size: 36, required: false },
    { key: "description", type: "string", size: 500, required: true },
    { key: "quantity", type: "float", required: true, defaultValue: 1, min: 0 },
    { key: "unitPrice", type: "float", required: true, min: 0 },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "sortOrder", type: "integer", required: false, defaultValue: 0, min: 0 },
    // 'quotation' is a relationship → quotations
  ],
};

const invoices: CollDef = {
  id: "invoices",
  name: "Invoices",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "quotationId", type: "string", size: 36, required: false },
    { key: "installmentId", type: "string", size: 36, required: false },
    { key: "invoiceNumber", type: "string", size: 50, required: true },
    {
      key: "status",
      type: "enum",
      elements: ["draft", "sent", "paid", "partially_paid", "overdue", "cancelled"],
      required: true,
      defaultValue: "draft",
    },
    { key: "subtotal", type: "float", required: true, min: 0 },
    { key: "taxRate", type: "float", required: false, defaultValue: 18, min: 0, max: 100 },
    { key: "taxAmount", type: "float", required: false, min: 0 },
    { key: "discount", type: "float", required: false, defaultValue: 0, min: 0 },
    { key: "total", type: "float", required: true, min: 0 },
    { key: "issueDate", type: "datetime", required: true },
    { key: "dueDate", type: "datetime", required: true },
    { key: "notes", type: "string", size: 10000, required: false },
    { key: "upiId", type: "string", size: 100, required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
    // 'client' is a relationship → clients
  ],
};

const invoiceItems: CollDef = {
  id: "invoice_items",
  name: "Invoice Items",
  attributes: [
    { key: "description", type: "string", size: 500, required: true },
    { key: "quantity", type: "float", required: true, defaultValue: 1, min: 0 },
    { key: "unitPrice", type: "float", required: true, min: 0 },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "sortOrder", type: "integer", required: false, defaultValue: 0, min: 0 },
    // 'invoice' is a relationship → invoices
  ],
};

const invoicePayments: CollDef = {
  id: "invoice_payments",
  name: "Invoice Payments",
  attributes: [
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "paymentDate", type: "datetime", required: true },
    {
      key: "paymentMethod",
      type: "enum",
      elements: ["bank_transfer", "upi", "cash", "cheque", "card", "other"],
      required: true,
    },
    { key: "reference", type: "string", size: 200, required: false },
    { key: "notes", type: "string", size: 500, required: false },
    // 'invoice' is a relationship → invoices
  ],
};

// ============================================================================
// 6. DOCUMENT MANAGEMENT
// ============================================================================

const documents: CollDef = {
  id: "documents",
  name: "Documents",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "fileId", type: "string", size: 36, required: true },
    { key: "bucketId", type: "string", size: 36, required: true },
    { key: "mimeType", type: "string", size: 100, required: false },
    { key: "size", type: "integer", required: false, min: 0 },
    { key: "uploadedBy", type: "string", size: 36, required: false },
  ],
};

const documentLinks: CollDef = {
  id: "document_links",
  name: "Document Links",
  attributes: [
    {
      key: "entityType",
      type: "enum",
      elements: ["project", "task", "client", "case_study", "invoice", "quotation"],
      required: true,
    },
    { key: "entityId", type: "string", size: 36, required: true },
    // 'document' is a relationship → documents
  ],
};

// ============================================================================
// 7. CATALOG & PORTFOLIO
// ============================================================================

const services: CollDef = {
  id: "services",
  name: "Services",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 10000, required: false },
    { key: "category", type: "string", size: 100, required: false },
    { key: "defaultPrice", type: "float", required: false, min: 0 },
    { key: "isActive", type: "boolean", required: false, defaultValue: true },
  ],
};

const deliverables: CollDef = {
  id: "deliverables",
  name: "Deliverables",
  attributes: [
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 1000, required: false },
    { key: "estimatedHours", type: "float", required: false, min: 0 },
    // 'service' is a relationship → services
  ],
};

const caseStudies: CollDef = {
  id: "case_studies",
  name: "Case Studies",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "title", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 10000, required: false },
    { key: "industry", type: "string", size: 100, required: false },
    { key: "liveUrl", type: "url", required: false },
    { key: "featuredImageId", type: "string", size: 36, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["draft", "published"],
      required: true,
      defaultValue: "draft",
    },
    { key: "publishedAt", type: "datetime", required: false },
  ],
};

// ============================================================================
// 8. SYSTEM
// ============================================================================

const activities: CollDef = {
  id: "activities",
  name: "Activities",
  attributes: [
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userName", type: "string", size: 200, required: true },
    {
      key: "action",
      type: "enum",
      elements: [
        "created",
        "updated",
        "deleted",
        "status_changed",
        "assigned",
        "commented",
        "logged_time",
        "uploaded",
      ],
      required: true,
    },
    { key: "target", type: "string", size: 200, required: true },
    {
      key: "targetType",
      type: "enum",
      elements: [
        "project",
        "task",
        "client",
        "quotation",
        "invoice",
        "expense",
        "document",
        "time_log",
        "team",
        "milestone",
        "case_study",
        "budget",
        "service",
        "deliverable",
        "role",
      ],
      required: true,
    },
    { key: "targetId", type: "string", size: 36, required: false },
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "details", type: "string", size: 500, required: false },
  ],
};

// ============================================================================
// EXPORTS
// ============================================================================

/** All 26 collections in creation order (independent first, dependents after) */
const workspaceInvites: CollDef = {
  id: "workspace_invites",
  name: "Workspace invitations",
  attributes: [
    { key: "email", type: "email", required: true },
    { key: "tokenHash", type: "string", size: 64, required: true },
    { key: "kind", type: "enum", elements: ["staff", "client"], required: true },
    { key: "targetId", type: "string", size: 36, required: true },
    { key: "expiresAt", type: "datetime", required: true },
  ],
};

export const COLLECTIONS: CollDef[] = [
  // Independent collections (no relationships to other AMS collections)
  roles,
  workspaceInvites,
  clients,
  services,
  documents,
  // Dependent on above
  userRoles,
  clientUsers,
  projects,
  teams,
  deliverables,
  documentLinks,
  // Dependent on projects
  milestones,
  budgets,
  quotations,
  invoices,
  // Dependent on above
  teamMembers,
  budgetInstallments,
  quotationItems,
  invoiceItems,
  invoicePayments,
  // Independent (manual FKs only)
  tasks,
  taskDependencies,
  taskComments,
  timeLogs,
  expenses,
  caseStudies,
  activities,
];

/**
 * Native Appwrite relationships.
 * All are ManyToOne (from child to parent), twoWay enabled.
 * Created AFTER all collections and non-relationship attributes exist.
 */
export const RELATIONSHIPS: RelDef[] = [
  // Identity & Access
  {
    from: "user_roles",
    to: "roles",
    type: "manyToOne",
    twoWay: true,
    key: "role",
    twoWayKey: "userRoles",
    onDelete: "cascade",
  },
  // Client Management
  {
    from: "client_users",
    to: "clients",
    type: "manyToOne",
    twoWay: true,
    key: "client",
    twoWayKey: "clientUsers",
    onDelete: "cascade",
  },
  // Project & Team
  {
    from: "projects",
    to: "clients",
    type: "manyToOne",
    twoWay: true,
    key: "client",
    twoWayKey: "projects",
    onDelete: "setNull",
  },
  {
    from: "milestones",
    to: "projects",
    type: "manyToOne",
    twoWay: true,
    key: "project",
    twoWayKey: "milestones",
    onDelete: "cascade",
  },
  {
    from: "teams",
    to: "projects",
    type: "manyToOne",
    twoWay: true,
    key: "project",
    twoWayKey: "teams",
    onDelete: "cascade",
  },
  {
    from: "team_members",
    to: "teams",
    type: "manyToOne",
    twoWay: true,
    key: "team",
    twoWayKey: "members",
    onDelete: "cascade",
  },
  // Financials
  {
    from: "budgets",
    to: "projects",
    type: "manyToOne",
    twoWay: true,
    key: "project",
    twoWayKey: "budgets",
    onDelete: "cascade",
  },
  {
    from: "budget_installments",
    to: "budgets",
    type: "manyToOne",
    twoWay: true,
    key: "budget",
    twoWayKey: "installments",
    onDelete: "cascade",
  },
  {
    from: "quotations",
    to: "clients",
    type: "manyToOne",
    twoWay: true,
    key: "client",
    twoWayKey: "quotations",
    onDelete: "setNull",
  },
  {
    from: "quotation_items",
    to: "quotations",
    type: "manyToOne",
    twoWay: true,
    key: "quotation",
    twoWayKey: "items",
    onDelete: "cascade",
  },
  {
    from: "invoices",
    to: "clients",
    type: "manyToOne",
    twoWay: true,
    key: "client",
    twoWayKey: "invoices",
    onDelete: "setNull",
  },
  {
    from: "invoice_items",
    to: "invoices",
    type: "manyToOne",
    twoWay: true,
    key: "invoice",
    twoWayKey: "items",
    onDelete: "cascade",
  },
  {
    from: "invoice_payments",
    to: "invoices",
    type: "manyToOne",
    twoWay: true,
    key: "invoice",
    twoWayKey: "payments",
    onDelete: "cascade",
  },
  // Documents
  {
    from: "document_links",
    to: "documents",
    type: "manyToOne",
    twoWay: true,
    key: "document",
    twoWayKey: "links",
    onDelete: "cascade",
  },
  // Catalog
  {
    from: "deliverables",
    to: "services",
    type: "manyToOne",
    twoWay: true,
    key: "service",
    twoWayKey: "deliverables",
    onDelete: "cascade",
  },
];

/** Database indexes for query performance */
export const INDEXES: IdxDef[] = [
  { collection: "documents", key: "idx_file_bucket", type: "key", attributes: ["fileId", "bucketId"] },
  { collection: "workspace_invites", key: "unique_hash", type: "unique", attributes: ["tokenHash"] },
  { collection: "workspace_invites", key: "idx_expiry", type: "key", attributes: ["expiresAt"] },
  // Identity & Access
  { collection: "user_roles", key: "idx_userId", type: "key", attributes: ["userId"] },
  { collection: "user_roles", key: "idx_unique_userId", type: "unique", attributes: ["userId"] },
  { collection: "roles", key: "idx_name", type: "unique", attributes: ["name"] },

  // Clients
  { collection: "clients", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "clients", key: "idx_name_search", type: "fulltext", attributes: ["name"] },
  { collection: "client_users", key: "idx_userId", type: "key", attributes: ["userId"] },

  // Projects
  { collection: "projects", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "projects", key: "idx_priority", type: "key", attributes: ["priority"] },

  // Milestones
  { collection: "milestones", key: "idx_status", type: "key", attributes: ["status"] },

  // Team Members
  { collection: "team_members", key: "idx_userId", type: "key", attributes: ["userId"] },

  // Tasks
  { collection: "tasks", key: "idx_projectId", type: "key", attributes: ["projectId"] },
  { collection: "tasks", key: "idx_milestoneId", type: "key", attributes: ["milestoneId"] },
  { collection: "tasks", key: "idx_assigneeId", type: "key", attributes: ["assigneeId"] },
  { collection: "tasks", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "tasks", key: "idx_priority", type: "key", attributes: ["priority"] },

  // Task Dependencies
  { collection: "task_dependencies", key: "idx_taskId", type: "key", attributes: ["taskId"] },
  { collection: "task_dependencies", key: "idx_dependsOn", type: "key", attributes: ["dependsOnTaskId"] },

  // Task Comments
  { collection: "task_comments", key: "idx_taskId", type: "key", attributes: ["taskId"] },

  // Time Logs
  { collection: "time_logs", key: "idx_taskId", type: "key", attributes: ["taskId"] },
  { collection: "time_logs", key: "idx_userId", type: "key", attributes: ["userId"] },
  { collection: "time_logs", key: "idx_logDate", type: "key", attributes: ["logDate"] },

  // Expenses
  { collection: "expenses", key: "idx_projectId", type: "key", attributes: ["projectId"] },
  { collection: "expenses", key: "idx_category", type: "key", attributes: ["category"] },

  // Quotations
  { collection: "quotations", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "quotations", key: "idx_quotationNumber", type: "unique", attributes: ["quotationNumber"] },

  // Invoices
  { collection: "invoices", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "invoices", key: "idx_invoiceNumber", type: "unique", attributes: ["invoiceNumber"] },
  { collection: "invoices", key: "idx_projectId", type: "key", attributes: ["projectId"] },

  // Document Links
  { collection: "document_links", key: "idx_entity", type: "key", attributes: ["entityType", "entityId"] },

  // Services
  { collection: "services", key: "idx_isActive", type: "key", attributes: ["isActive"] },
  { collection: "services", key: "idx_name_search", type: "fulltext", attributes: ["name"] },

  // Case Studies
  { collection: "case_studies", key: "idx_status", type: "key", attributes: ["status"] },

  // Activities
  { collection: "activities", key: "idx_targetType", type: "key", attributes: ["targetType"] },
  { collection: "activities", key: "idx_userId", type: "key", attributes: ["userId"] },
  { collection: "activities", key: "idx_targetId", type: "key", attributes: ["targetId"] },
  { collection: "activities", key: "idx_projectId", type: "key", attributes: ["projectId"] },
];

/** Default seed data for the roles collection */
export const DEFAULT_ROLES = [
  {
    name: "super_admin",
    description: "Full system access with all permissions",
    permissions: ["*"],
  },
  {
    name: "admin",
    description: "Administrative access for managing most resources",
    permissions: [
      "manage_users",
      "manage_clients",
      "manage_projects",
      "manage_finances",
      "manage_documents",
      "manage_services",
      "view_reports",
    ],
  },
  {
    name: "member",
    description: "Standard team member access",
    permissions: [
      "view_clients",
      "manage_tasks",
      "log_time",
      "view_projects",
      "upload_documents",
      "view_reports",
    ],
  },
  {
    name: "client",
    description: "External client portal access",
    permissions: [
      "view_own_projects",
      "view_own_invoices",
      "view_own_quotations",
      "view_own_documents",
    ],
  },
];

export const WORKSPACE_REGISTRY_TABLES: CollDef[] = [
  { id: slotsTable, name: "Available workspaces", attributes: [] },
  {
    id: organizationsTable,
    name: "Organizations",
    attributes: [
      { key: "name", type: "string", size: 100, required: true },
      { key: "ownerId", type: "string", size: 36, required: true },
    ],
  },
];

export const WORKSPACE_REGISTRY_INDEXES: IdxDef[] = [
  { collection: organizationsTable, key: "unique_owner", type: "unique", attributes: ["ownerId"] },
];
