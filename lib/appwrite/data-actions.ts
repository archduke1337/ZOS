"use server"

import { ID, Query } from "node-appwrite"
import { createSessionClient, createAdminClient, getLoggedInUser } from "./server"
import { appwriteConfig } from "./config"
import { revalidatePath } from "next/cache"
import type { Client, Project, Task, TeamMember, Quote, Expense, QuoteService, TaskChecklist } from "./types"

/**
 * DATA ACTIONS SERVER FUNCTIONS
 * 
 * This file contains all server-side data manipulation functions for the Zocav CRM.
 * Functions are organized by data type: Clients, Projects, Tasks, Team, Quotes, Expenses, Invoices, and Activities.
 * 
 * All functions:
 * - Use createSessionClient() for user-specific queries
 * - Use createAdminClient() for admin operations
 * - Check user authentication with getLoggedInUser()
 * - Log activities for audit trail
 * - Revalidate paths to update UI cache
 */

// ============================================================================
// CLIENTS - Client management functions
// ============================================================================

export async function getClients(): Promise<Client[]> {
  try {
    const { databases } = await createSessionClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.clients, [
      Query.orderDesc("$createdAt"),
      Query.limit(100),
    ])
    return response.documents as Client[]
  } catch {
    return []
  }
}

export async function getClient(id: string): Promise<Client | null> {
  try {
    const { databases } = await createAdminClient()
    const doc = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.clients, id)
    return doc as Client
  } catch {
    return null
  }
}

export async function createClient(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) {
    throw new Error("Unauthorized")
  }

  const { databases } = await createAdminClient()

  const data = {
    name: formData.get("name") as string,
    industry: formData.get("industry") as string,
    description: (formData.get("description") as string) || "",
    email: formData.get("email") as string,
    phone: (formData.get("phone") as string) || "",
    totalSpend: 0,
    satisfaction: 0,
    lastContact: new Date().toISOString(),
    lastUpdatedBy: user.name,
  }

  await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.clients, ID.unique(), data)

  await logActivity("created", data.name, "client", `New client added`)

  revalidatePath("/clients")
  revalidatePath("/")
}

export async function updateClient(id: string, formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const data = {
    name: formData.get("name") as string,
    industry: formData.get("industry") as string,
    description: (formData.get("description") as string) || "",
    email: formData.get("email") as string,
    phone: (formData.get("phone") as string) || "",
    satisfaction: formData.get("satisfaction") ? parseInt(formData.get("satisfaction") as string, 10) : 0,
    lastUpdatedBy: user.name,
  }

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.clients, id, data)

  await logActivity("updated", data.name, "client", `Client information updated`)

  revalidatePath("/clients")
  revalidatePath("/")
}

export async function deleteClient(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const client = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.clients, id)

  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.clients, id)

  await logActivity("deleted", client.name, "client", `Client removed`)

  revalidatePath("/clients")
  revalidatePath("/")
}

// ============================================================================
// PROJECTS - Project management functions
// ============================================================================

export async function getProjects(): Promise<Project[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.projects, [
      Query.orderDesc("$createdAt"),
      Query.limit(100),
    ])
    return response.documents as Project[]
  } catch {
    return []
  }
}

export async function getProject(id: string): Promise<Project | null> {
  try {
    const { databases } = await createAdminClient()
    const doc = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, id)
    return doc as Project
  } catch {
    return null
  }
}

export async function createProject(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const services = formData.getAll("services") as string[]
  const teamMemberIds = formData.getAll("teamMemberIds") as string[]

  const data = {
    name: formData.get("name") as string,
    clientId: formData.get("clientId") as string,
    description: formData.get("description") as string,
    services: services,
    teamMemberIds: teamMemberIds,
    budget: Number.parseFloat(formData.get("budget") as string) || 0,
    spent: 0,
    priority: formData.get("priority") as string || "medium",
    status: "todo",
    deadline: formData.get("deadline") as string,
    progress: 0,
    lastUpdatedBy: user.name,
  }

  await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, ID.unique(), data)

  await logActivity("created", data.name, "project", `New project started`)

  revalidatePath("/projects")
  revalidatePath("/")
}

export async function updateProject(id: string, formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const data: Record<string, unknown> = {
    lastUpdatedBy: user.name,
  }

  if (formData.has("name")) data.name = formData.get("name")
  if (formData.has("description")) data.description = formData.get("description")
  if (formData.has("priority")) data.priority = formData.get("priority")
  if (formData.has("status")) data.status = formData.get("status")
  if (formData.has("progress")) data.progress = Number.parseInt(formData.get("progress") as string)
  if (formData.has("spent")) data.spent = Number.parseFloat(formData.get("spent") as string)
  if (formData.has("deadline")) data.deadline = formData.get("deadline")
  if (formData.has("services")) {
    const services = formData.getAll("services") as string[]
    data.services = services
  }
  if (formData.has("teamMemberIds")) {
    const teamMemberIds = formData.getAll("teamMemberIds") as string[]
    data.teamMemberIds = teamMemberIds
  }

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, id, data)

  const project = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, id)

  await logActivity(
    "updated",
    project.name,
    "project",
    `Project ${data.status ? `status changed to ${data.status}` : "updated"}`,
  )

  revalidatePath("/projects")
  revalidatePath("/")
}

export async function updateProjectStatus(id: string, status: string) {
  const formData = new FormData()
  formData.set("status", status)
  return updateProject(id, formData)
}

export async function deleteProject(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const project = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, id)

  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, id)

  await logActivity("deleted", project.name, "project", `Project removed`)

  revalidatePath("/projects")
  revalidatePath("/")
}

// ============================================================================
// TASKS - Task management functions
// ============================================================================

export async function getTasks(): Promise<Task[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.tasks, [
      Query.orderDesc("$createdAt"),
      Query.limit(200),
    ])
    return response.documents as Task[]
  } catch {
    return []
  }
}

export async function getTasksByProject(projectId: string): Promise<Task[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.tasks, [
      Query.equal("projectId", projectId),
      Query.orderDesc("$createdAt"),
    ])
    return response.documents as Task[]
  } catch {
    return []
  }
}

export async function createTask(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const checklist: TaskChecklist[] = []
  const checklistItems = formData.getAll("checklistItem") as string[]
  checklistItems.forEach((item) => {
    if (item.trim()) {
      checklist.push({ text: item, done: false })
    }
  })

  const data = {
    projectId: formData.get("projectId") as string,
    name: formData.get("name") as string,
    assigneeId: (formData.get("assigneeId") as string) || "",
    dueDate: (formData.get("dueDate") as string) || null,
    priority: (formData.get("priority") as string) || "medium",
    status: "todo",
    checklist: JSON.stringify(checklist),
    timeLogged: 0,
    comments: 0,
  }

  await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.tasks, ID.unique(), data)

  await logActivity("created", data.name, "task", `New task added`)

  revalidatePath("/projects")
  revalidatePath("/team")
}

export async function updateTask(id: string, formData: FormData) {
  const { databases } = await createAdminClient()

  const data: Record<string, unknown> = {}

  if (formData.has("name")) data.name = formData.get("name")
  if (formData.has("status")) data.status = formData.get("status")
  if (formData.has("priority")) data.priority = formData.get("priority")
  if (formData.has("assigneeId")) data.assigneeId = formData.get("assigneeId")
  if (formData.has("dueDate")) data.dueDate = formData.get("dueDate")
  if (formData.has("checklist")) data.checklist = formData.get("checklist")
  if (formData.has("timeLogged")) data.timeLogged = Number.parseFloat(formData.get("timeLogged") as string)

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.tasks, id, data)

  const task = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.tasks, id)

  await logActivity("updated", task.name, "task", `Task ${data.status ? `marked as ${data.status}` : "updated"}`)

  revalidatePath("/projects")
  revalidatePath("/team")
}

export async function updateTaskStatus(id: string, status: string) {
  const formData = new FormData()
  formData.set("status", status)
  return updateTask(id, formData)
}

export async function deleteTask(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const task = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.tasks, id)

  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.tasks, id)

  await logActivity("deleted", task.name, "task", `Task removed`)

  revalidatePath("/projects")
  revalidatePath("/team")
}

// ============================================================================
// TEAM - Team member management functions
// ============================================================================

export async function getTeam(): Promise<TeamMember[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.team, [
      Query.orderAsc("name"),
      Query.limit(50),
    ])
    return response.documents as TeamMember[]
  } catch {
    return []
  }
}

export async function getTeamMember(id: string): Promise<TeamMember | null> {
  try {
    const { databases } = await createAdminClient()
    const doc = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.team, id)
    return doc as TeamMember
  } catch {
    return null
  }
}

export async function updateTeamMember(id: string, formData: FormData) {
  const { databases } = await createAdminClient()

  const data: Record<string, unknown> = {}

  if (formData.has("name")) data.name = formData.get("name")
  if (formData.has("role")) data.role = formData.get("role")

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.team, id, data)

  revalidatePath("/team")
}

// ============================================================================
// QUOTES - Quote and proposal management functions
// ============================================================================

export async function getQuotes(): Promise<Quote[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.quotes, [
      Query.orderDesc("$createdAt"),
      Query.limit(100),
    ])
    return response.documents as Quote[]
  } catch {
    return []
  }
}

export async function createQuote(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const servicesJson = formData.get("services") as string
  const services: QuoteService[] = JSON.parse(servicesJson)
  const total = services.reduce((sum, s) => sum + s.price, 0)

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 30)

  const data = {
    clientId: formData.get("clientId") as string,
    services: servicesJson,
    total,
    status: "pending",
    createdBy: user.name,
    expiresAt: expiresAt.toISOString(),
  }

  const doc = await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, ID.unique(), data)

  // Get client name for activity
  const client = await databases.getDocument(
    appwriteConfig.databaseId,
    appwriteConfig.collections.clients,
    data.clientId,
  )

  await logActivity("created", `${client.name} Quote`, "quote", `₹${total.toLocaleString()} proposal sent`)

  revalidatePath("/quotes")
  revalidatePath("/")
  
  return { success: true, quoteId: doc.$id }
}

export async function updateQuoteStatus(id: string, status: string) {
  const { databases } = await createAdminClient()

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, id, { status })

  const quote = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, id)
  const client = await databases.getDocument(
    appwriteConfig.databaseId,
    appwriteConfig.collections.clients,
    quote.clientId,
  )

  await logActivity("updated", `${client.name} Quote`, "quote", `Quote marked as ${status}`)

  revalidatePath("/quotes")
}

export async function deleteQuote(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()
  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, id)
  revalidatePath("/quotes")
}

// ============================================================================
// EXPENSES - Expense tracking functions
// ============================================================================

export async function getExpenses(): Promise<Expense[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.expenses, [
      Query.orderDesc("$createdAt"),
      Query.limit(200),
    ])
    return response.documents as Expense[]
  } catch {
    return []
  }
}

export async function getExpensesByProject(projectId: string): Promise<Expense[]> {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.expenses, [
      Query.equal("projectId", projectId),
      Query.orderDesc("$createdAt"),
    ])
    return response.documents as Expense[]
  } catch {
    return []
  }
}

export async function createExpense(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const amount = Number.parseFloat(formData.get("amount") as string)

  const data = {
    projectId: formData.get("projectId") as string,
    category: formData.get("category") as string,
    amount,
    receiptId: (formData.get("receiptId") as string) || "",
    addedBy: user.name,
  }

  const doc = await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, ID.unique(), data)

  await logActivity("added", `₹${amount.toLocaleString()}`, "expense", data.category)

  // Update project spent amount
  const project = await databases.getDocument(
    appwriteConfig.databaseId,
    appwriteConfig.collections.projects,
    data.projectId,
  )
  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, data.projectId, {
    spent: (project.spent || 0) + amount,
  })

  revalidatePath("/expenses")
  revalidatePath("/projects")
  revalidatePath("/")
  
  return { success: true, expenseId: doc.$id }
}

export async function deleteExpense(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const expense = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, id)

  // Update project spent amount
  const project = await databases.getDocument(
    appwriteConfig.databaseId,
    appwriteConfig.collections.projects,
    expense.projectId,
  )
  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.projects, expense.projectId, {
    spent: Math.max(0, (project.spent || 0) - expense.amount),
  })

  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, id)

  revalidatePath("/expenses")
  revalidatePath("/projects")
}

// ============================================================================
// ACTIVITIES - Activity logging and audit trail functions
// ============================================================================

export async function getActivities(limit = 50) {
  try {
    const { databases } = await createAdminClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.activities, [
      Query.orderDesc("$createdAt"),
      Query.limit(limit),
    ])
    return response.documents
  } catch {
    return []
  }
}

export async function logActivity(action: string, target: string, targetType: string, details: string) {
  try {
    const user = await getLoggedInUser()
    if (!user) return

    const { databases } = await createAdminClient()

    await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.activities, ID.unique(), {
      userId: user.$id,
      userName: user.name,
      action,
      target,
      targetType,
      details,
    })
  } catch {
    // Don't fail the main operation if activity logging fails
  }
}

// ============ DASHBOARD STATS ============

export async function getDashboardStats() {
  try {
    const [clients, projects, expenses] = await Promise.all([getClients(), getProjects(), getExpenses()])

    const totalRevenue = clients.reduce((sum, c) => sum + (c.totalSpend || 0), 0)
    const activeProjects = projects.filter((p) => p.status !== "done").length
    const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0)

    const projectsByStatus = {
      todo: projects.filter((p) => p.status === "todo").length,
      "in-progress": projects.filter((p) => p.status === "in-progress").length,
      review: projects.filter((p) => p.status === "review").length,
      done: projects.filter((p) => p.status === "done").length,
    }

    return {
      totalRevenue,
      totalClients: clients.length,
      activeProjects,
      totalExpenses,
      projectsByStatus,
    }
  } catch {
    return {
      totalRevenue: 0,
      totalClients: 0,
      activeProjects: 0,
      totalExpenses: 0,
      projectsByStatus: { todo: 0, "in-progress": 0, review: 0, done: 0 },
    }
  }
}

// ============================================================================
// INVOICES - Invoice and billing management functions
// ============================================================================

export async function createInvoice(formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const items = formData.getAll("items") as string[]
  const parsedItems = items.map((item) => JSON.parse(item))
  const expenseIds = formData.getAll("relatedExpenses") as string[]
  const quoteIds = formData.getAll("relatedQuotes") as string[]

  const data = {
    clientId: formData.get("clientId") as string,
    projectId: formData.get("projectId") as string,
    invoiceNumber: formData.get("invoiceNumber") as string,
    items: JSON.stringify(parsedItems),
    subtotal: Number.parseFloat(formData.get("subtotal") as string) || 0,
    tax: Number.parseFloat(formData.get("tax") as string) || 0,
    total: Number.parseFloat(formData.get("total") as string) || 0,
    status: "draft",
    issueDate: formData.get("issueDate") as string,
    dueDate: formData.get("dueDate") as string,
    paymentMethod: formData.get("paymentMethod") as string || "",
    upi: formData.get("upi") as string || "", // Optional override for default UPI ID
    notes: formData.get("notes") as string || "",
    relatedExpenses: expenseIds,
    relatedQuotes: quoteIds,
    createdBy: user.name,
  }

  try {
    await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, ID.unique(), data)
    await logActivity("created", data.invoiceNumber, "invoice", `New invoice created`)
    revalidatePath("/invoices")
    return { success: true }
  } catch (error) {
    console.error("Error creating invoice:", error)
    throw error
  }
}

export async function getInvoices() {
  const { databases } = await createAdminClient()

  try {
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.invoices)
    return (response.documents as any[]).map((doc) => ({
      ...doc,
      items: typeof doc.items === "string" ? JSON.parse(doc.items) : doc.items,
    }))
  } catch {
    return []
  }
}

export async function updateInvoiceStatus(id: string, status: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const data: Record<string, any> = {
    status,
  }

  if (status === "paid") {
    data.paidDate = new Date().toISOString()
  }

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, id, data)

  await logActivity("updated", `Invoice status to ${status}`, "invoice", `Status changed`)

  revalidatePath("/invoices")
}

export async function deleteInvoice(id: string) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, id)

  await logActivity("deleted", "Invoice", "invoice", `Invoice deleted`)

  revalidatePath("/invoices")
}

export async function updateInvoiceExpenses(invoiceId: string, expenseIds: string[]) {
  const { databases } = await createAdminClient()

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, invoiceId, {
    relatedExpenses: expenseIds,
  })

  revalidatePath("/invoices")
}

export async function updateInvoiceQuotes(invoiceId: string, quoteIds: string[]) {
  const { databases } = await createAdminClient()

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, invoiceId, {
    relatedQuotes: quoteIds,
  })

  revalidatePath("/invoices")
}

export async function getInvoicesByProject(projectId: string) {
  const { databases } = await createAdminClient()

  try {
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.invoices, [
      Query.equal("projectId", projectId),
    ])
    return (response.documents as any[]).map((doc) => ({
      ...doc,
      items: typeof doc.items === "string" ? JSON.parse(doc.items) : doc.items,
    }))
  } catch {
    return []
  }
}

export async function getInvoicesByClient(clientId: string) {
  const { databases } = await createAdminClient()

  try {
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.invoices, [
      Query.equal("clientId", clientId),
    ])
    return (response.documents as any[]).map((doc) => ({
      ...doc,
      items: typeof doc.items === "string" ? JSON.parse(doc.items) : doc.items,
    }))
  } catch {
    return []
  }
}

export async function updateInvoice(id: string, formData: FormData) {
  const user = await getLoggedInUser()
  if (!user) throw new Error("Unauthorized")

  const { databases } = await createAdminClient()

  const items = formData.getAll("items") as string[]
  const parsedItems = items.map((item) => JSON.parse(item))

  const data = {
    clientId: formData.get("clientId") as string,
    projectId: formData.get("projectId") as string,
    items: JSON.stringify(parsedItems),
    subtotal: Number.parseFloat(formData.get("subtotal") as string) || 0,
    tax: Number.parseFloat(formData.get("tax") as string) || 0,
    total: Number.parseFloat(formData.get("total") as string) || 0,
    issueDate: formData.get("issueDate") as string,
    dueDate: formData.get("dueDate") as string,
    paymentMethod: formData.get("paymentMethod") as string || "",
    upi: formData.get("upi") as string || "", // Optional override for default UPI ID
    notes: formData.get("notes") as string || "",
  }

  try {
    await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, id, data)
    await logActivity("updated", `Invoice ${formData.get("invoiceNumber")}`, "invoice", `Invoice updated`)
    revalidatePath("/invoices")
    return { success: true }
  } catch (error) {
    console.error("Error updating invoice:", error)
    throw error
  }
}

// ============================================================================
// RECEIPTS - Receipt management functions
// ============================================================================

export async function getReceipts() {
  try {
    const { databases } = await createSessionClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.receipts, [
      Query.orderDesc("$createdAt"),
      Query.limit(500),
    ])
    return response.documents
  } catch {
    return []
  }
}

export async function getReceiptsByDocument(documentType: string, documentId: string) {
  try {
    const { databases } = await createSessionClient()
    const response = await databases.listDocuments(appwriteConfig.databaseId, appwriteConfig.collections.receipts, [
      Query.equal("documentType", documentType),
      Query.equal("documentId", documentId),
      Query.orderDesc("$createdAt"),
    ])
    return response.documents
  } catch {
    return []
  }
}

export async function createReceipt(fileId: string, fileName: string, fileSize: number, mimeType: string, documentType: string, documentId: string) {
  try {
    const user = await getLoggedInUser()
    const { databases } = await createSessionClient()

    const receipt = {
      fileId,
      fileName,
      fileSize,
      mimeType,
      documentType,
      documentId,
      uploadedBy: user?.$id || "unknown",
      uploadedAt: new Date().toISOString(),
    }

    const doc = await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.receipts, ID.unique(), receipt)
    await logActivity("created", `Receipt ${fileName}`, "file", `Receipt uploaded for ${documentType}`)
    revalidatePath("/receipts")
    return doc
  } catch (error) {
    console.error("Error creating receipt record:", error)
    throw error
  }
}

export async function deleteReceipt(receiptId: string, fileId: string) {
  try {
    const { databases, storage } = await createSessionClient()
    
    // Delete from storage
    await storage.deleteFile(appwriteConfig.buckets.receipts, fileId)
    
    // Delete receipt record from database
    await databases.deleteDocument(appwriteConfig.databaseId, appwriteConfig.collections.receipts, receiptId)
    
    await logActivity("deleted", "Receipt", "file", "Receipt deleted")
    revalidatePath("/receipts")
    return { success: true }
  } catch (error) {
    console.error("Error deleting receipt:", error)
    throw error
  }
}

export async function linkReceiptToExpense(receiptId: string, expenseId: string) {
  try {
    const { databases } = await createSessionClient()
    const expense = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, expenseId)
    
    // Update expense with receipt ID
    await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, expenseId, {
      receiptId,
    })
    
    revalidatePath("/expenses")
    return { success: true }
  } catch (error) {
    console.error("Error linking receipt to expense:", error)
    throw error
  }
}

export async function linkReceiptToInvoice(receiptId: string, invoiceId: string) {
  try {
    const { databases } = await createSessionClient()
    const invoice = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, invoiceId)
    
    const receiptIds = invoice.receiptIds ? JSON.parse(invoice.receiptIds) : []
    if (!receiptIds.includes(receiptId)) {
      receiptIds.push(receiptId)
    }
    
    await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, invoiceId, {
      receiptIds: JSON.stringify(receiptIds),
    })
    
    revalidatePath("/invoices")
    return { success: true }
  } catch (error) {
    console.error("Error linking receipt to invoice:", error)
    throw error
  }
}

export async function linkReceiptToQuote(receiptId: string, quoteId: string) {
  try {
    const { databases } = await createSessionClient()
    const quote = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, quoteId)
    
    const receiptIds = quote.receiptIds ? JSON.parse(quote.receiptIds) : []
    if (!receiptIds.includes(receiptId)) {
      receiptIds.push(receiptId)
    }
    
    await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, quoteId, {
      receiptIds: JSON.stringify(receiptIds),
    })
    
    revalidatePath("/quotes")
    return { success: true }
  } catch (error) {
    console.error("Error linking receipt to quote:", error)
    throw error
  }
}

export async function unlinkReceipt(receiptId: string, documentType: string, documentId: string) {
  try {
    const { databases } = await createSessionClient()
    
    if (documentType === "expense") {
      await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, documentId, {
        receiptId: "",
      })
    } else if (documentType === "invoice") {
      const invoice = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, documentId)
      const receiptIds = invoice.receiptIds ? JSON.parse(invoice.receiptIds) : []
      const filtered = receiptIds.filter((id: string) => id !== receiptId)
      await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.invoices, documentId, {
        receiptIds: JSON.stringify(filtered),
      })
    } else if (documentType === "quote") {
      const quote = await databases.getDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, quoteId)
      const receiptIds = quote.receiptIds ? JSON.parse(quote.receiptIds) : []
      const filtered = receiptIds.filter((id: string) => id !== receiptId)
      await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, documentId, {
        receiptIds: JSON.stringify(filtered),
      })
    }
    
    revalidatePath("/receipts")
    return { success: true }
  } catch (error) {
    console.error("Error unlinking receipt:", error)
    throw error
  }
}
