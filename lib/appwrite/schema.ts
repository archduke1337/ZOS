import { organizationsTable, slotsTable } from "../workspaces/resources";

/**
 * AMS Database Schema Definition
 * ===============================
 * Single source of truth for the complete Appwrite database structure.
 *
 * Modules:
 * 1. Identity & Access Management  (roles, user_roles)
 * 2. Client Management             (clients, client_users)
 * 3. Project Orchestration          (projects, milestones)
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
    // Descriptive metadata only. Authorization reads `name` (super_admin/admin/
    // member) through lib/auth/guards.ts; nothing enforces these strings.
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
    { key: "state", type: "string", size: 50, required: false },
    { key: "gstin", type: "string", size: 15, required: false },
    {
      key: "status",
      type: "enum",
      elements: ["active", "inactive", "lead"],
      required: true,
      defaultValue: "active",
    },
    { key: "leadStage", type: "string", size: 30, required: false },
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
    // 2000 not 10000: TablesDB caps cumulative column size per table, and
    // description already takes 10000 (see COLUMN_LIMIT_EXCEEDED in setup).
    { key: "internalNotes", type: "string", size: 2000, required: false },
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
    { key: "archivedAt", type: "datetime", required: false },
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
    { key: "clientApprovedAt", type: "datetime", required: false },
    { key: "clientApprovedBy", type: "string", size: 36, required: false },
    // 'project' is a relationship → projects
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

const clientComments: CollDef = {
  id: "client_comments",
  name: "Client Comments",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: true },
    { key: "clientId", type: "string", size: 36, required: true },
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userName", type: "string", size: 100, required: true },
    {
      key: "authorType",
      type: "enum",
      elements: ["client", "staff"],
      required: true,
    },
    { key: "body", type: "string", size: 2000, required: true },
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
    { key: "billable", type: "boolean", required: false, defaultValue: true },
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
    // Optimistic-concurrency counter: payment flows increment it inside
    // their transaction; Appwrite conflicts competing writers (verified
    // live — same-value writes do NOT conflict, changed values do).
    { key: "version", type: "integer", required: false, defaultValue: 0, min: 0 },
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
    { key: "gstAmount", type: "float", required: false, min: 0 },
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
    { key: "taxRate", type: "float", required: false, defaultValue: 0, min: 0, max: 100 },
    { key: "taxAmount", type: "float", required: false, min: 0 },
    { key: "discount", type: "float", required: false, defaultValue: 0, min: 0 },
    { key: "total", type: "float", required: true, min: 0 },
    { key: "validUntil", type: "datetime", required: false },
    { key: "notes", type: "string", size: 10000, required: false },
    // 2000 not 10000: cumulative column size per table is capped (see projects).
    { key: "internalNotes", type: "string", size: 2000, required: false },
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
    { key: "taxRate", type: "float", required: false, defaultValue: 0, min: 0, max: 100 },
    { key: "taxAmount", type: "float", required: false, min: 0 },
    { key: "cgstAmount", type: "float", required: false, min: 0 },
    { key: "sgstAmount", type: "float", required: false, min: 0 },
    { key: "igstAmount", type: "float", required: false, min: 0 },
    { key: "discount", type: "float", required: false, defaultValue: 0, min: 0 },
    { key: "total", type: "float", required: true, min: 0 },
    { key: "currency", type: "string", size: 3, required: false, defaultValue: "INR" },
    { key: "issueDate", type: "datetime", required: true },
    { key: "dueDate", type: "datetime", required: true },
    { key: "notes", type: "string", size: 10000, required: false },
    // 2000 not 10000: cumulative column size per table is capped (see projects).
    { key: "internalNotes", type: "string", size: 2000, required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
    // Optimistic-concurrency counter (see budgets.version).
    { key: "version", type: "integer", required: false, defaultValue: 0, min: 0 },
    // 'client' is a relationship → clients
  ],
};

const invoiceItems: CollDef = {
  id: "invoice_items",
  name: "Invoice Items",
  attributes: [
    { key: "serviceId", type: "string", size: 36, required: false },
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
    { key: "tdsAmount", type: "float", required: false, defaultValue: 0, min: 0 },
    { key: "paymentDate", type: "datetime", required: true },
    {
      key: "paymentMethod",
      type: "enum",
      elements: ["bank_transfer", "upi", "cash", "cheque", "card", "other"],
      required: true,
    },
    { key: "reference", type: "string", size: 200, required: false },
    { key: "notes", type: "string", size: 500, required: false },
    // Client-generated key so a lost-response retry cannot double-book a
    // staff payment; uniqueness is enforced by index where present.
    { key: "idempotencyKey", type: "string", size: 64, required: false },
    // Set only for gateway bookings (e.g. "razorpay:pay_…"): the dedupe key
    // the webhook path checks, with a unique index as the DB backstop.
    { key: "gatewayReference", type: "string", size: 200, required: false },
    // 'invoice' is a relationship → invoices
  ],
};

/**
 * Persisted Razorpay payment links. Links used to exist only at the provider,
 * so the app could neither expire/revoke stale links nor tell how much money
 * was collected outside the ledger. `invoiceId` is a plain string FK.
 */
const paymentLinks: CollDef = {
  id: "payment_links",
  name: "Payment Links",
  attributes: [
    { key: "invoiceId", type: "string", size: 36, required: true },
    { key: "provider", type: "string", size: 20, required: true },
    { key: "referenceId", type: "string", size: 100, required: true },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "status", type: "enum", elements: ["active", "paid", "cancelled", "expired"], required: true, defaultValue: "active" },
    { key: "channel", type: "string", size: 20, required: false },
    { key: "expiresAt", type: "datetime", required: false },
    // The provider short URL the payer opens. Persisted so the agency-issued
    // link can be surfaced in the client portal (initiation is agency-side).
    { key: "url", type: "string", size: 500, required: false },
  ],
};

/**
 * Gateway events that could not be booked (paid but cancelled/draft/missing
 * invoice, over-collection excess, refund notices). The webhook dead-letter
 * queue: reconciliation reads this table instead of server logs.
 */
const gatewayEvents: CollDef = {
  id: "gateway_events",
  name: "Gateway Events",
  attributes: [
    { key: "eventType", type: "string", size: 100, required: true },
    { key: "invoiceId", type: "string", size: 36, required: false },
    { key: "providerPaymentId", type: "string", size: 100, required: false },
    { key: "amountCents", type: "integer", required: false, min: 0 },
    { key: "reason", type: "string", size: 200, required: false },
  ],
};

/**
 * Record of a client user accepting the portal terms for a given version.
 * One row per acceptance; `clientId` is a plain string FK.
 */
const termsAcceptances: CollDef = {
  id: "terms_acceptances",
  name: "Terms Acceptances",
  attributes: [
    { key: "clientId", type: "string", size: 36, required: true },
    { key: "userId", type: "string", size: 36, required: true },
    { key: "userEmail", type: "email", required: true },
    { key: "termsVersion", type: "string", size: 20, required: true },
    { key: "ipAddress", type: "string", size: 45, required: false },
    { key: "userAgent", type: "string", size: 500, required: false },
    { key: "acceptedAt", type: "datetime", required: true },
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
    // SHA-256 hex of the file bytes (client-computed): makes upload retries
    // distinguish "same file again" from "corrected file, same name+size".
    { key: "contentHash", type: "string", size: 64, required: false },
    { key: "versionOf", type: "string", size: 36, required: false },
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
        "template",
        "contract",
      ],
      required: true,
    },
    { key: "targetId", type: "string", size: 36, required: false },
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "details", type: "string", size: 500, required: false },
  ],
};

/**
 * Reusable document body templates (invoice notes, quotation cover/scope
 * text, contract clauses) with `{{variable}}` placeholders filled in when a
 * template is picked in the invoice/quotation builders. Admin-edited drafts:
 * seeded defaults from lib/templates/seeds.ts are ordinary rows once created.
 */
const templates: CollDef = {
  id: "templates",
  name: "Templates",
  attributes: [
    {
      key: "kind",
      type: "enum",
      elements: ["invoice", "quotation", "contract"],
      required: true,
      defaultValue: "invoice",
    },
    { key: "name", type: "string", size: 200, required: true },
    { key: "description", type: "string", size: 500, required: false },
    { key: "body", type: "string", size: 10000, required: true },
  ],
};

/**
 * Singleton workspace profile (GST/bank identity), stored as one row with
 * id "default". Drives the GST split on invoices and printed letterheads.
 */
const workspaceProfile: CollDef = {
  id: "workspace_profile",
  name: "Workspace Profile",
  attributes: [
    { key: "legalName", type: "string", size: 200, required: false },
    { key: "gstin", type: "string", size: 15, required: false },
    { key: "state", type: "string", size: 50, required: false },
    { key: "address", type: "string", size: 500, required: false },
    { key: "email", type: "email", required: false },
    { key: "phone", type: "string", size: 20, required: false },
    { key: "bankName", type: "string", size: 100, required: false },
    { key: "accountName", type: "string", size: 100, required: false },
    { key: "accountNumber", type: "string", size: 50, required: false },
    { key: "ifsc", type: "string", size: 20, required: false },
    { key: "pan", type: "string", size: 15, required: false },
  ],
};

/**
 * Credit notes against an invoice. Credits reduce the amount receivable
 * exactly like settled payments, without pretending money was received.
 * `invoiceId` is a plain string FK (no native relationship).
 */
const creditNotes: CollDef = {
  id: "credit_notes",
  name: "Credit Notes",
  attributes: [
    { key: "invoiceId", type: "string", size: 36, required: true },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "reason", type: "string", size: 500, required: false },
    { key: "notes", type: "string", size: 2000, required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
    // Client-generated per dialog submission: a lost-response retry replays
    // the same key and returns the original credit instead of duplicating it.
    { key: "idempotencyKey", type: "string", size: 64, required: false },
  ],
};

/**
 * Recurring billing schedules. The daily cron (lib/cron/reminders.ts) reads
 * active rows whose `nextDate` has arrived and materialises a draft invoice
 * (staff sends it from the invoices page) or an expense row, then advances
 * `nextDate` by `intervalMonths`. `clientId`/`projectId` are plain string
 * FKs, matching the expenses table convention.
 */
const recurringInvoices: CollDef = {
  id: "recurring_invoices",
  name: "Recurring Invoices",
  attributes: [
    { key: "clientId", type: "string", size: 36, required: true },
    { key: "projectId", type: "string", size: 36, required: false },
    { key: "description", type: "string", size: 500, required: false },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "intervalMonths", type: "integer", required: true, defaultValue: 1, min: 1, max: 12 },
    { key: "nextDate", type: "datetime", required: true },
    { key: "active", type: "boolean", required: true, defaultValue: true },
    { key: "notes", type: "string", size: 2000, required: false },
  ],
};

const recurringExpenses: CollDef = {
  id: "recurring_expenses",
  name: "Recurring Expenses",
  attributes: [
    { key: "projectId", type: "string", size: 36, required: true },
    { key: "category", type: "string", size: 100, required: true },
    { key: "amount", type: "float", required: true, min: 0 },
    { key: "description", type: "string", size: 500, required: false },
    { key: "intervalMonths", type: "integer", required: true, defaultValue: 1, min: 1, max: 12 },
    { key: "nextDate", type: "datetime", required: true },
    { key: "active", type: "boolean", required: true, defaultValue: true },
  ],
};

/**
 * Contract snapshot sent to a client for signature. `body` is the rendered
 * template text captured at creation and never changes afterwards; the
 * signature evidence lives in contract_acceptances. Plain string FKs.
 */
const contracts: CollDef = {
  id: "contracts",
  name: "Contracts",
  attributes: [
    { key: "templateId", type: "string", size: 36, required: false },
    { key: "clientId", type: "string", size: 36, required: true },
    { key: "title", type: "string", size: 200, required: true },
    { key: "body", type: "string", size: 10000, required: true },
    {
      key: "status",
      type: "enum",
      elements: ["draft", "sent", "accepted", "declined"],
      required: true,
      defaultValue: "draft",
    },
    { key: "amount", type: "float", required: false, min: 0 },
    { key: "sentAt", type: "datetime", required: false },
    { key: "createdBy", type: "string", size: 36, required: false },
  ],
};

/**
 * Evidence row for one portal signature: who signed, the typed signature,
 * IP/user-agent at acceptance, and a SHA-256 hash binding the contract body
 * to the signer details. Immutable once written.
 */
const contractAcceptances: CollDef = {
  id: "contract_acceptances",
  name: "Contract Acceptances",
  attributes: [
    { key: "contractId", type: "string", size: 36, required: true },
    { key: "clientId", type: "string", size: 36, required: true },
    { key: "userId", type: "string", size: 36, required: true },
    { key: "signerName", type: "string", size: 200, required: true },
    { key: "signerDesignation", type: "string", size: 200, required: false },
    { key: "signerCompany", type: "string", size: 200, required: false },
    { key: "signerEmail", type: "email", required: true },
    { key: "signerPhone", type: "string", size: 20, required: false },
    { key: "signatureText", type: "string", size: 200, required: true },
    { key: "ipAddress", type: "string", size: 45, required: false },
    { key: "userAgent", type: "string", size: 500, required: false },
    { key: "bodyHash", type: "string", size: 64, required: true },
    { key: "acceptedAt", type: "datetime", required: true },
    // Set when the signed-copy document was filed successfully after signing.
    { key: "signedCopyDocumentId", type: "string", size: 36, required: false },
  ],
};

// ============================================================================
// EXPORTS
// ============================================================================

/** All workspace collections in creation order (independent first, dependents after) */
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
  paymentLinks,
  gatewayEvents,
  termsAcceptances,
  templates,
  contracts,
  contractAcceptances,
  workspaceProfile,
  recurringInvoices,
  recurringExpenses,
  // Dependent on above
  userRoles,
  clientUsers,
  projects,
  deliverables,
  documentLinks,
  // Dependent on projects
  milestones,
  budgets,
  quotations,
  invoices,
  // Dependent on above
  budgetInstallments,
  quotationItems,
  invoiceItems,
  invoicePayments,
  creditNotes,
  // Independent (manual FKs only)
  tasks,
  taskDependencies,
  taskComments,
  clientComments,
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

/**
 * Database indexes for query performance.
 *
 * Relationship columns are deliberately absent: Appwrite indexes them
 * implicitly and rejects explicit indexes on them (verified live —
 * `column_type_invalid` on invoice_payments.invoice), so the many-to-one
 * filters (payments by invoice, budgets by project, …) are covered.
 */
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
  { collection: "client_users", key: "idx_unique_userId", type: "unique", attributes: ["userId"] },

  // Projects
  { collection: "projects", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "projects", key: "idx_priority", type: "key", attributes: ["priority"] },

  // Milestones
  { collection: "milestones", key: "idx_status", type: "key", attributes: ["status"] },

  // Tasks
  { collection: "tasks", key: "idx_projectId", type: "key", attributes: ["projectId"] },
  { collection: "tasks", key: "idx_milestoneId", type: "key", attributes: ["milestoneId"] },
  { collection: "tasks", key: "idx_assigneeId", type: "key", attributes: ["assigneeId"] },
  { collection: "tasks", key: "idx_status", type: "key", attributes: ["status"] },
  { collection: "tasks", key: "idx_priority", type: "key", attributes: ["priority"] },

  // Task Dependencies
  { collection: "task_dependencies", key: "idx_taskId", type: "key", attributes: ["taskId"] },
  { collection: "task_dependencies", key: "idx_dependsOn", type: "key", attributes: ["dependsOnTaskId"] },
  { collection: "task_dependencies", key: "idx_unique_pair", type: "unique", attributes: ["taskId", "dependsOnTaskId", "type"] },

  // Task Comments
  { collection: "task_comments", key: "idx_taskId", type: "key", attributes: ["taskId"] },

  // Client Comments
  { collection: "client_comments", key: "idx_projectId", type: "key", attributes: ["projectId"] },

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

  // Invoice Payments (idempotency backstops for staff retries + gateway dedupe)
  { collection: "invoice_payments", key: "idx_unique_idempotencyKey", type: "unique", attributes: ["idempotencyKey"] },
  { collection: "invoice_payments", key: "idx_unique_gatewayReference", type: "unique", attributes: ["gatewayReference"] },

  // Templates
  { collection: "templates", key: "idx_kind", type: "key", attributes: ["kind"] },

  // Payment Links & Gateway Events
  { collection: "payment_links", key: "idx_invoiceId", type: "key", attributes: ["invoiceId"] },
  { collection: "payment_links", key: "idx_referenceId", type: "unique", attributes: ["referenceId"] },
  { collection: "gateway_events", key: "idx_invoiceId", type: "key", attributes: ["invoiceId"] },
  { collection: "credit_notes", key: "idx_invoiceId", type: "key", attributes: ["invoiceId"] },
  { collection: "credit_notes", key: "idx_unique_idempotencyKey", type: "unique", attributes: ["idempotencyKey"] },
  { collection: "invoices", key: "idx_installmentId", type: "key", attributes: ["installmentId"] },

  // Recurring billing
  { collection: "recurring_invoices", key: "idx_nextDate", type: "key", attributes: ["nextDate"] },
  { collection: "recurring_expenses", key: "idx_nextDate", type: "key", attributes: ["nextDate"] },

  // Terms Acceptances
  { collection: "terms_acceptances", key: "idx_clientId", type: "key", attributes: ["clientId"] },

  // Contracts
  { collection: "contracts", key: "idx_clientId", type: "key", attributes: ["clientId"] },
  { collection: "contract_acceptances", key: "idx_contractId", type: "key", attributes: ["contractId"] },
  { collection: "contract_acceptances", key: "idx_clientId", type: "key", attributes: ["clientId"] },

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

/**
 * Default seed data for the roles collection.
 *
 * Only `name` and `description` carry meaning. Capabilities are not modelled:
 * `guards.ts` authorizes by role name alone, so do not add permission strings
 * here expecting them to be enforced.
 */
export const DEFAULT_ROLES = [
  {
    name: "super_admin",
    description: "Full system access with all permissions",
  },
  {
    name: "admin",
    description: "Administrative access: manages workspace access, clients, delivery and finances",
  },
  {
    name: "member",
    description: "Standard team member access: delivery, time logs and documents",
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
