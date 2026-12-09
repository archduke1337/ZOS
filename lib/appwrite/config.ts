/**
 * AMS Appwrite Configuration
 * ==========================
 * Central config for all Appwrite resource IDs.
 * Collection IDs match those defined in schema.ts and created by setup-database.ts.
 */

const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || "";
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT || "";
const databaseId = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || "";

export const appwriteConfig = {
  endpoint,
  projectId,
  databaseId,

  // ── Collection IDs ──────────────────────────────────────────────────────
  collections: {
    // Identity & Access Management
    workspaceInvites: process.env.NEXT_PUBLIC_AMS_WORKSPACE_INVITES_COLLECTION_ID || "workspace_invites",
    roles: process.env.NEXT_PUBLIC_AMS_ROLES_COLLECTION_ID || "roles",
    userRoles: process.env.NEXT_PUBLIC_AMS_USER_ROLES_COLLECTION_ID || "user_roles",

    // Client Management
    clients: process.env.NEXT_PUBLIC_AMS_CLIENTS_COLLECTION_ID || "clients",
    clientUsers: process.env.NEXT_PUBLIC_AMS_CLIENT_USERS_COLLECTION_ID || "client_users",

    // Project & Team Orchestration
    projects: process.env.NEXT_PUBLIC_AMS_PROJECTS_COLLECTION_ID || "projects",
    milestones: process.env.NEXT_PUBLIC_AMS_MILESTONES_COLLECTION_ID || "milestones",

    // Task Management & Time Tracking
    tasks: process.env.NEXT_PUBLIC_AMS_TASKS_COLLECTION_ID || "tasks",
    taskDependencies: process.env.NEXT_PUBLIC_AMS_TASK_DEPS_COLLECTION_ID || "task_dependencies",
    taskComments: process.env.NEXT_PUBLIC_AMS_TASK_COMMENTS_COLLECTION_ID || "task_comments",
    timeLogs: process.env.NEXT_PUBLIC_AMS_TIME_LOGS_COLLECTION_ID || "time_logs",

    // Financials & Billing
    budgets: process.env.NEXT_PUBLIC_AMS_BUDGETS_COLLECTION_ID || "budgets",
    budgetInstallments: process.env.NEXT_PUBLIC_AMS_BUDGET_INSTALLMENTS_COLLECTION_ID || "budget_installments",
    expenses: process.env.NEXT_PUBLIC_AMS_EXPENSES_COLLECTION_ID || "expenses",
    quotations: process.env.NEXT_PUBLIC_AMS_QUOTATIONS_COLLECTION_ID || "quotations",
    quotationItems: process.env.NEXT_PUBLIC_AMS_QUOTATION_ITEMS_COLLECTION_ID || "quotation_items",
    invoices: process.env.NEXT_PUBLIC_AMS_INVOICES_COLLECTION_ID || "invoices",
    invoiceItems: process.env.NEXT_PUBLIC_AMS_INVOICE_ITEMS_COLLECTION_ID || "invoice_items",
    invoicePayments: process.env.NEXT_PUBLIC_AMS_INVOICE_PAYMENTS_COLLECTION_ID || "invoice_payments",
    paymentLinks: process.env.NEXT_PUBLIC_AMS_PAYMENT_LINKS_COLLECTION_ID || "payment_links",
    gatewayEvents: process.env.NEXT_PUBLIC_AMS_GATEWAY_EVENTS_COLLECTION_ID || "gateway_events",
    recurringInvoices: process.env.NEXT_PUBLIC_AMS_RECURRING_INVOICES_COLLECTION_ID || "recurring_invoices",
    recurringExpenses: process.env.NEXT_PUBLIC_AMS_RECURRING_EXPENSES_COLLECTION_ID || "recurring_expenses",
    contracts: process.env.NEXT_PUBLIC_AMS_CONTRACTS_COLLECTION_ID || "contracts",
    contractAcceptances: process.env.NEXT_PUBLIC_AMS_CONTRACT_ACCEPTANCES_COLLECTION_ID || "contract_acceptances",
    workspaceProfile: process.env.NEXT_PUBLIC_AMS_WORKSPACE_PROFILE_COLLECTION_ID || "workspace_profile",
    creditNotes: process.env.NEXT_PUBLIC_AMS_CREDIT_NOTES_COLLECTION_ID || "credit_notes",
    termsAcceptances: process.env.NEXT_PUBLIC_AMS_TERMS_ACCEPTANCES_COLLECTION_ID || "terms_acceptances",
    templates: process.env.NEXT_PUBLIC_AMS_TEMPLATES_COLLECTION_ID || "templates",

    // Document Management
    documents: process.env.NEXT_PUBLIC_AMS_DOCUMENTS_COLLECTION_ID || "documents",
    documentLinks: process.env.NEXT_PUBLIC_AMS_DOCUMENT_LINKS_COLLECTION_ID || "document_links",

    // Catalog & Portfolio
    services: process.env.NEXT_PUBLIC_AMS_SERVICES_COLLECTION_ID || "services",
    deliverables: process.env.NEXT_PUBLIC_AMS_DELIVERABLES_COLLECTION_ID || "deliverables",
    caseStudies: process.env.NEXT_PUBLIC_AMS_CASE_STUDIES_COLLECTION_ID || "case_studies",

    // System
    activities: process.env.NEXT_PUBLIC_AMS_ACTIVITIES_COLLECTION_ID || "activities",
    clientComments: process.env.NEXT_PUBLIC_AMS_CLIENT_COMMENTS_COLLECTION_ID || "client_comments",
  },

  // ── Storage Bucket IDs ──────────────────────────────────────────────────
  buckets: {
    avatars: process.env.NEXT_PUBLIC_AMS_AVATARS_BUCKET_ID || "avatars",
    documents: process.env.NEXT_PUBLIC_AMS_DOCUMENTS_BUCKET_ID || "documents",
    receipts: process.env.NEXT_PUBLIC_AMS_RECEIPTS_BUCKET_ID || "receipts",
  },
} as const;

