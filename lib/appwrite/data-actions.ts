"use server"

import { ID, Query } from "node-appwrite"
import { createSessionClient, createAdminClient, getLoggedInUser } from "./server"
import { appwriteConfig } from "./config"
import { revalidatePath } from "next/cache"
import type { Client, Project, Task, TeamMember, Quote, Expense, QuoteService, TaskChecklist } from "./types"

// ============ CLIENTS ============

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
    const { databases } = await createSessionClient()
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
    email: formData.get("email") as string,
    phone: (formData.get("phone") as string) || "",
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

// ============ PROJECTS ============

export async function getProjects(): Promise<Project[]> {
  try {
    const { databases } = await createSessionClient()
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
    const { databases } = await createSessionClient()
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

  const data = {
    name: formData.get("name") as string,
    clientId: formData.get("clientId") as string,
    services: JSON.stringify(services),
    budget: Number.parseFloat(formData.get("budget") as string) || 0,
    spent: 0,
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
  if (formData.has("status")) data.status = formData.get("status")
  if (formData.has("progress")) data.progress = Number.parseInt(formData.get("progress") as string)
  if (formData.has("spent")) data.spent = Number.parseFloat(formData.get("spent") as string)
  if (formData.has("deadline")) data.deadline = formData.get("deadline")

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

// ============ TASKS ============

export async function getTasks(): Promise<Task[]> {
  try {
    const { databases } = await createSessionClient()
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
    const { databases } = await createSessionClient()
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

// ============ TEAM ============

export async function getTeam(): Promise<TeamMember[]> {
  try {
    const { databases } = await createSessionClient()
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
    const { databases } = await createSessionClient()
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
  if (formData.has("hourlyRate")) data.hourlyRate = Number.parseFloat(formData.get("hourlyRate") as string)

  await databases.updateDocument(appwriteConfig.databaseId, appwriteConfig.collections.team, id, data)

  revalidatePath("/team")
}

// ============ QUOTES ============

export async function getQuotes(): Promise<Quote[]> {
  try {
    const { databases } = await createSessionClient()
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

  await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.quotes, ID.unique(), data)

  // Get client name for activity
  const client = await databases.getDocument(
    appwriteConfig.databaseId,
    appwriteConfig.collections.clients,
    data.clientId,
  )

  await logActivity("created", `${client.name} Quote`, "quote", `₹${total.toLocaleString()} proposal sent`)

  revalidatePath("/quotes")
  revalidatePath("/")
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

// ============ EXPENSES ============

export async function getExpenses(): Promise<Expense[]> {
  try {
    const { databases } = await createSessionClient()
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
    const { databases } = await createSessionClient()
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

  await databases.createDocument(appwriteConfig.databaseId, appwriteConfig.collections.expenses, ID.unique(), data)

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

// ============ ACTIVITIES ============

export async function getActivities(limit = 50) {
  try {
    const { databases } = await createSessionClient()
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
