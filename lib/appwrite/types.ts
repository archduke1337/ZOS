import type { Models } from "appwrite"

// Client type
export interface Client extends Models.Document {
  name: string
  industry: string
  description: string
  totalSpend: number
  lastContact: string
  satisfaction: number
  email: string
  phone: string
  lastUpdatedBy: string
}

// Project type
export interface Project extends Models.Document {
  name: string
  clientId: string
  description: string
  services: string[]
  teamMemberIds: string[]
  budget: number
  spent: number
  priority: "low" | "medium" | "high"
  status: "todo" | "in-progress" | "review" | "done"
  deadline: string
  progress: number
  lastUpdatedBy: string
}

// Task type
export interface Task extends Models.Document {
  projectId: string
  name: string
  assigneeId: string
  dueDate: string
  priority: "low" | "medium" | "high"
  status: "todo" | "in-progress" | "review" | "done"
  checklist: TaskChecklist[] // Parsed from JSON string
  timeLogged: number
  comments: number
}

export interface TaskChecklist {
  text: string
  done: boolean
}

// Team member type
export interface TeamMember extends Models.Document {
  name: string
  role: string
  email: string
  avatarId: string
  userId: string
}

// Quote type
export interface Quote extends Models.Document {
  clientId: string
  services: QuoteService[] // Parsed from JSON string
  total: number
  status: "pending" | "signed" | "expired"
  createdBy: string
  expiresAt: string
  receiptIds?: string[] // Array of receipt file IDs
}

export interface QuoteService {
  name: string
  price: number
}

// Expense type
export interface Expense extends Models.Document {
  projectId: string
  category: string
  amount: number
  receiptId: string
  addedBy: string
}

// Invoice types
export interface InvoiceItem {
  description: string
  quantity: number
  rate: number
  amount: number
}

export interface Invoice extends Models.Document {
  clientId: string
  projectId: string
  invoiceNumber: string
  items: InvoiceItem[] // Parsed from JSON string
  subtotal: number
  tax: number
  total: number
  status: "draft" | "sent" | "paid" | "overdue"
  issueDate: string
  dueDate: string
  paidDate?: string
  paymentMethod?: string
  upi?: string // Optional: override default UPI ID from company settings
  notes?: string
  relatedExpenses: string[]
  relatedQuotes: string[]
  receiptIds?: string[] // Array of receipt file IDs
  createdBy: string
}

// Activity type
export interface Activity extends Models.Document {
  userId: string
  userName: string
  action: string
  target: string
  targetType: "project" | "task" | "client" | "quote" | "invoice" | "expense" | "file" | "time"
  details: string
}

// Receipt type
export interface Receipt extends Models.Document {
  fileId: string
  fileName: string
  fileSize: number
  mimeType: string
  documentType: "expense" | "invoice" | "quote"
  documentId: string
  uploadedBy: string
  uploadedAt: string
}

// User with team data
export interface UserWithTeam {
  id: string
  email: string
  name: string
  teamMember?: TeamMember
}
