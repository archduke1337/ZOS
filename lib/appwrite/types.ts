import type { Models } from "appwrite"

// Client type
export interface Client extends Models.Document {
  name: string
  industry: string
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
  services: string[]
  budget: number
  spent: number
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
  hourlyRate: number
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

// Activity type
export interface Activity extends Models.Document {
  userId: string
  userName: string
  action: string
  target: string
  targetType: "project" | "task" | "client" | "quote" | "expense" | "file" | "time"
  details: string
}

// User with team data
export interface UserWithTeam {
  id: string
  email: string
  name: string
  teamMember?: TeamMember
}
