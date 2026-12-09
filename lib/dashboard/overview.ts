import { relationId } from "@/lib/appwrite/activity-project"
import { summarizeCollections } from "@/lib/finance/collections"
import { toCents } from "@/lib/finance/invoice-state"
import type { Invoice, InvoicePayment } from "@/lib/appwrite/types"

export type OverviewProject = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  name: string
  status: string
  priority: string
  client?: unknown
  startDate?: string | null
  expectedEndDate?: string | null
}

export type OverviewTask = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  status: string
  dueDate?: string | null
  assigneeId?: string | null
}

export type OverviewInvoice = Pick<Invoice, "$id" | "status" | "total" | "issueDate" | "dueDate"> & {
  $createdAt?: string | null
  $updatedAt?: string | null
}

export type OverviewQuotation = {
  $id: string
  $updatedAt?: string | null
  $createdAt?: string | null
  status: string
}

export type OverviewExpense = {
  $id: string
  $updatedAt?: string | null
  $createdAt?: string | null
  amount: number
}

export type OverviewBudget = {
  $id: string
  totalAmount: number
  project?: unknown
}

export type OverviewClient = { $id: string; name: string }

export type OverviewStaffMember = { userId: string; name: string; email: string }

export type OverviewPayment = Pick<InvoicePayment, "$id" | "amount" | "tdsAmount" | "paymentDate" | "invoice">

export type DashboardOverviewInput = {
  projects: OverviewProject[]
  tasks: OverviewTask[]
  clients: OverviewClient[]
  expenses: OverviewExpense[]
  invoices: OverviewInvoice[]
  quotations: OverviewQuotation[]
  budgets: OverviewBudget[]
  staff: OverviewStaffMember[]
  payments: OverviewPayment[]
  paymentsAvailable: boolean
  portalClients: number
}

export type DashboardOverviewData = {
  counts: { clients: number; projects: number; tasks: number; invoices: number; staff: number; portalClients: number }
  lastUpdated: string | null
  paymentsAvailable: boolean
  stats: {
    activeProjects: number
    completedProjects: number
    overdueTasks: number
    completedTasks: number
    totalTasks: number
    taskCompletion: number
    totalRevenue: number
    pendingRevenue: number
    totalExpenses: number
    netProfit: number
    totalBudget: number
    totalSpent: number
    budgetUtilization: number
    acceptedQuotes: number
    pendingQuotes: number
    quoteConversion: number
  }
  billingTrend: { day: string; billed: number }[]
  taskCounts: { backlog: number; todo: number; in_progress: number; in_review: number; done: number }
  recentProjects: {
    $id: string
    name: string
    clientName: string
    priority: string
    status: string
    startDate: string | null
    budgetTotal: number | null
  }[]
  upcomingDeadlines: { $id: string; name: string; clientName: string; daysLeft: number }[]
  teamWorkload: { userId: string; displayName: string; activeTasks: number }[]
}

/**
 * Everything the staff overview renders, aggregated from rows the server
 * already fetched. Pure so the definitions (which statuses count, the UTC
 * trend window, the team slice) can be tested without Appwrite.
 */
export function buildDashboardOverview(input: DashboardOverviewInput, now = new Date()): DashboardOverviewData {
  const { projects, tasks, clients, expenses, invoices, quotations, budgets, staff, payments } = input

  const clientNames = new Map(clients.map(client => [client.$id, client.name]))
  const clientNameFor = (value: unknown) => {
    const clientId = relationId(value)
    if (!clientId) return "No Client"
    return clientNames.get(clientId) || "Unknown Client"
  }

  const activeProjects = projects.filter(p => p.status === "active" || p.status === "on_hold").length
  const completedProjects = projects.filter(p => p.status === "completed").length
  const overdueTasks = tasks.filter(
    t => t.dueDate && new Date(t.dueDate) < now && t.status !== "done" && t.status !== "cancelled",
  ).length
  const completedTasks = tasks.filter(t => t.status === "done").length
  const totalTasks = tasks.length

  const { collected: totalRevenue, outstanding: pendingRevenue } = summarizeCollections(
    invoices as unknown as Invoice[],
    payments,
  )
  const totalExpenses = expenses.reduce((acc, e) => acc + toCents(e.amount || 0), 0) / 100
  const totalBudget = budgets.reduce((sum, budget) => sum + toCents(budget.totalAmount || 0), 0) / 100

  const acceptedQuotes = quotations.filter(q => q.status === "accepted").length
  const pendingQuotes = quotations.filter(q => q.status === "sent" || q.status === "draft").length

  const budgetByProject = new Map<string, number>()
  for (const budget of budgets) {
    const projectId = relationId(budget.project)
    if (!projectId) continue
    budgetByProject.set(projectId, (budgetByProject.get(projectId) ?? 0) + toCents(budget.totalAmount || 0))
  }

  const trendDays = new Map<string, number>()
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date(now)
    date.setUTCDate(date.getUTCDate() - offset)
    trendDays.set(date.toISOString().slice(0, 10), 0)
  }
  for (const invoice of invoices) {
    const date = invoice.issueDate?.slice(0, 10)
    if (date && trendDays.has(date) && invoice.status !== "draft" && invoice.status !== "cancelled") {
      trendDays.set(date, (trendDays.get(date) ?? 0) + toCents(invoice.total || 0))
    }
  }
  const billingTrend = Array.from(trendDays, ([date, billedCents]) => ({ day: date.slice(5), billed: billedCents / 100 }))

  const taskCounts = {
    backlog: tasks.filter(t => t.status === "backlog").length,
    todo: tasks.filter(t => t.status === "todo").length,
    in_progress: tasks.filter(t => t.status === "in_progress").length,
    in_review: tasks.filter(t => t.status === "in_review").length,
    done: completedTasks,
  }

  const upcomingDeadlines = projects
    .filter(p => p.expectedEndDate && new Date(p.expectedEndDate) >= now && p.status !== "completed" && p.status !== "cancelled")
    .sort((a, b) => new Date(a.expectedEndDate!).getTime() - new Date(b.expectedEndDate!).getTime())
    .slice(0, 5)
    .map(p => ({
      $id: p.$id,
      name: p.name,
      clientName: clientNameFor(p.client),
      daysLeft: Math.ceil((new Date(p.expectedEndDate!).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
    }))

  const recentProjects = projects.slice(0, 5).map(p => ({
    $id: p.$id,
    name: p.name,
    clientName: clientNameFor(p.client),
    priority: p.priority,
    status: p.status,
    startDate: p.startDate ?? null,
    budgetTotal: budgetByProject.has(p.$id) ? budgetByProject.get(p.$id)! / 100 : null,
  }))

  const teamWorkload = staff.slice(0, 4).map(member => ({
    userId: member.userId,
    displayName: member.name || member.email || "Unknown",
    activeTasks: tasks.filter(t => t.assigneeId === member.userId && t.status !== "done" && t.status !== "cancelled").length,
  }))

  const timestamps = [...projects, ...tasks, ...invoices, ...expenses, ...quotations]
    .map(doc => new Date(doc.$updatedAt ?? doc.$createdAt ?? "").getTime())
    .filter(time => Number.isFinite(time))
  // Loop, not Math.max(...): spreading a row-sized array throws RangeError
  // around ~200k entries and would wedge the overview permanently.
  const lastUpdatedMs = timestamps.reduce((max, value) => Math.max(max, value), 0) || null

  return {
    counts: {
      clients: clients.length,
      projects: projects.length,
      tasks: tasks.length,
      invoices: invoices.length,
      staff: staff.length,
      portalClients: input.portalClients,
    },
    lastUpdated: lastUpdatedMs === null ? null : new Date(lastUpdatedMs).toISOString(),
    paymentsAvailable: input.paymentsAvailable,
    stats: {
      activeProjects,
      completedProjects,
      overdueTasks,
      completedTasks,
      totalTasks,
      taskCompletion: totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0,
      totalRevenue,
      pendingRevenue,
      totalExpenses,
      netProfit: Math.round((totalRevenue - totalExpenses) * 100) / 100,
      totalBudget,
      totalSpent: totalExpenses,
      budgetUtilization: totalBudget > 0 ? (totalExpenses / totalBudget) * 100 : 0,
      acceptedQuotes,
      pendingQuotes,
      quoteConversion: quotations.length > 0 ? (acceptedQuotes / quotations.length) * 100 : 0,
    },
    billingTrend,
    taskCounts,
    recentProjects,
    upcomingDeadlines,
    teamWorkload,
  }
}
