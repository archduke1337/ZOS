// Appwrite configuration with validation
const endpoint = process.env.NEXT_PUBLIC_APPWRITE_ENDPOINT || ""
const projectId = process.env.NEXT_PUBLIC_APPWRITE_PROJECT || ""
const databaseId = process.env.NEXT_PUBLIC_APPWRITE_DATABASE_ID || ""

export const appwriteConfig = {
  endpoint,
  projectId,
  databaseId,

  // Collection IDs
  collections: {
    clients: process.env.NEXT_PUBLIC_APPWRITE_CLIENTS_COLLECTION_ID || "clients",
    projects: process.env.NEXT_PUBLIC_APPWRITE_PROJECTS_COLLECTION_ID || "projects",
    tasks: process.env.NEXT_PUBLIC_APPWRITE_TASKS_COLLECTION_ID || "tasks",
    team: process.env.NEXT_PUBLIC_APPWRITE_TEAM_COLLECTION_ID || "team",
    quotes: process.env.NEXT_PUBLIC_APPWRITE_QUOTES_COLLECTION_ID || "quotes",
    invoices: process.env.NEXT_PUBLIC_APPWRITE_INVOICES_COLLECTION_ID || "invoices",
    expenses: process.env.NEXT_PUBLIC_APPWRITE_EXPENSES_COLLECTION_ID || "expenses",
    receipts: process.env.NEXT_PUBLIC_APPWRITE_RECEIPTS_COLLECTION_ID || "receipts",
    activities: process.env.NEXT_PUBLIC_APPWRITE_ACTIVITIES_COLLECTION_ID || "activities",
  },

  // Storage bucket IDs
  buckets: {
    avatars: process.env.NEXT_PUBLIC_APPWRITE_AVATARS_BUCKET_ID || "avatars",
    receipts: process.env.NEXT_PUBLIC_APPWRITE_RECEIPTS_BUCKET_ID || "receipts",
    files: process.env.NEXT_PUBLIC_APPWRITE_FILES_BUCKET_ID || "files",
  },
}

// Collection attribute definitions for reference
export const collectionSchemas = {
  clients: {
    name: "string",
    industry: "string",
    totalSpend: "float",
    lastContact: "datetime",
    satisfaction: "integer",
    email: "email",
    phone: "string",
    lastUpdatedBy: "string",
  },
  projects: {
    name: "string",
    clientId: "string",
    description: "string",
    services: "string[]",
    teamMemberIds: "string[]",
    budget: "float",
    spent: "float",
    priority: "string", // low, medium, high
    status: "string", // todo, in-progress, review, done
    deadline: "datetime",
    progress: "integer",
    lastUpdatedBy: "string",
  },
  tasks: {
    projectId: "string",
    name: "string",
    assigneeId: "string",
    dueDate: "datetime",
    priority: "string", // low, medium, high
    status: "string", // todo, in-progress, review, done
    checklist: "string", // JSON string
    timeLogged: "float",
    comments: "integer",
  },
  team: {
    name: "string",
    role: "string",
    email: "email",
    avatarId: "string",
    userId: "string", // Links to Appwrite auth user
  },
  quotes: {
    clientId: "string",
    services: "string", // JSON string
    total: "float",
    status: "string", // pending, signed, expired
    createdBy: "string",
    expiresAt: "datetime",
  },
  expenses: {
    projectId: "string",
    category: "string",
    amount: "float",
    receiptId: "string",
    addedBy: "string",
  },
  invoices: {
    clientId: "string",
    projectId: "string",
    invoiceNumber: "string",
    items: "string", // JSON string with line items
    subtotal: "float",
    tax: "float",
    total: "float",
    status: "string", // draft, sent, paid, overdue
    issueDate: "datetime",
    dueDate: "datetime",
    paidDate: "datetime",
    paymentMethod: "string",
    notes: "string",
    relatedExpenses: "string[]", // Array of expense IDs
    relatedQuotes: "string[]", // Array of quote IDs
    createdBy: "string",
  },
  activities: {
    userId: "string",
    action: "string",
    target: "string",
    targetType: "string",
    details: "string",
  },
}
