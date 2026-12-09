import { relationId } from "@/lib/appwrite/activity-project"
import { collectionChange } from "@/lib/finance/collections"
import { settledCents, toCents } from "@/lib/finance/invoice-state"

export type ReportsRange = "7d" | "30d" | "90d" | "365d" | "all"

export type ReportsProject = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  status: string
  client?: unknown
}
export type ReportsClient = { $id: string; name: string }
export type ReportsStaff = { userId: string; name: string; role: string }
export type ReportsExpense = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  amount: number
  gstAmount?: number | null
  category?: string | null
  expenseDate?: string | null
  projectId?: string | null
}
export type ReportsCredit = { $id: string; invoiceId: string; amount: number }
export type ReportsTimeLog = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  hours: number
  billable?: boolean | null
  logDate?: string | null
}
export type ReportsInvoice = {
  $id: string
  $updatedAt?: string | null
  $createdAt?: string | null
  status: string
  total: number
  issueDate: string
  dueDate?: string | null
  client?: unknown
}
export type ReportsQuotation = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  status: string
  total: number
}
export type ReportsTask = {
  $id: string
  $createdAt?: string | null
  $updatedAt?: string | null
  status: string
  dueDate?: string | null
  assigneeId?: string | null
}
export type ReportsPayment = { $id: string; amount: number; tdsAmount?: number | null; paymentDate: string; invoice: unknown }

export type ReportsOverviewInput = {
  projects: ReportsProject[]
  clients: ReportsClient[]
  staff: ReportsStaff[]
  expenses: ReportsExpense[]
  invoices: ReportsInvoice[]
  quotations: ReportsQuotation[]
  tasks: ReportsTask[]
  payments: ReportsPayment[]
  timeLogs?: ReportsTimeLog[]
  credits?: ReportsCredit[]
  paymentsAvailable: boolean
}

export type ReportsOverviewData = {
  range: ReportsRange
  paymentsAvailable: boolean
  lastUpdated: string | null
  expenseTransactions: number
  projectsTotal: number
  clientsTotal: number
  overviewMetrics: {
    totalRevenue: number
    totalExpenses: number
    netProfit: number
    profitMargin: number
    quotesValue: number
    acceptedQuotesValue: number
    conversionRate: number
    revenueTrend: number | null
    activeProjects: number
    completedProjects: number
    billableHours: number
    expenseGstTotal: number
  }
  expensesByCategory: { name: string; value: number }[]
  clientRevenue: { name: string; revenue: number; projects: number }[]
  monthlyTrend: { month: string; revenue: number; expenses: number; profit: number }[]
  invoiceStatus: { status: string; count: number; total: number }[]
  taskMetrics: {
    completed: number
    inProgress: number
    todo: number
    overdue: number
    total: number
    completionRate: number
  }
  teamWorkload: { name: string; role: string; completed: number; inProgress: number; total: number }[]
  receivablesAging: { key: string; label: string; amount: number; count: number }[]
  clientProfit: { clientId: string | null; name: string; revenue: number; expenses: number; profit: number }[]
}

const INVOICE_STATUSES = ["paid", "sent", "partially_paid", "overdue", "draft", "cancelled"] as const

/**
 * Everything the reports screen renders for one range, aggregated server-side.
 * Definitions mirror the previous client-side computations, with one fix:
 * "active projects" now counts on_hold alongside active, matching the
 * dashboard overview (reports previously counted active only).
 */
export function buildReportsOverview(input: ReportsOverviewInput, range: ReportsRange, now = new Date()): ReportsOverviewData {
  const { projects, clients, staff, expenses, invoices, quotations, tasks, payments } = input

  const period = (() => {
    if (range === "all") return null
    const days = Number.parseInt(range)
    const end = new Date(now)
    end.setUTCHours(0, 0, 0, 0)
    end.setUTCDate(end.getUTCDate() + 1)
    const start = new Date(end)
    start.setUTCDate(start.getUTCDate() - days)
    const previousStart = new Date(start)
    previousStart.setUTCDate(previousStart.getUTCDate() - days)
    return { start, end, previousStart }
  })()

  const inPeriod = (value: string | null | undefined) => {
    if (!period || !value) return !period
    const date = new Date(value)
    return date >= period.start && date < period.end
  }
  const createdInPeriod = (value: string | null | undefined) => {
    if (!period) return true
    return Boolean(value && new Date(value) >= period.start)
  }

  const filteredExpenses = expenses.filter(expense => inPeriod(expense.expenseDate || expense.$createdAt))
  const filteredInvoices = invoices.filter(invoice => inPeriod(invoice.issueDate))
  const filteredQuotes = quotations.filter(q => createdInPeriod(q.$createdAt))
  const filteredTasks = tasks.filter(t => createdInPeriod(t.$createdAt))
  const filteredPayments = payments.filter(payment => inPeriod(payment.paymentDate))
  const filteredTimeLogs = (input.timeLogs ?? []).filter(log => inPeriod(log.logDate || log.$createdAt))

  const totalRevenue = filteredPayments.reduce((sum, payment) => sum + toCents(payment.amount), 0) / 100
  const totalExpenses = filteredExpenses.reduce((sum, e) => sum + toCents(e.amount || 0), 0) / 100
  const quotesValue = filteredQuotes.reduce((sum, q) => sum + toCents(q.total || 0), 0) / 100
  const acceptedQuotesValue = filteredQuotes
    .filter(q => q.status === "accepted")
    .reduce((sum, q) => sum + toCents(q.total || 0), 0) / 100
  const previousPeriodRevenue = period ? payments.reduce((sum, payment) => {
    const date = new Date(payment.paymentDate)
    return date >= period.previousStart && date < period.start ? sum + toCents(payment.amount) : sum
  }, 0) / 100 : 0

  const overviewMetrics = {
    totalRevenue,
    totalExpenses,
    netProfit: Math.round((totalRevenue - totalExpenses) * 100) / 100,
    profitMargin: totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue) * 100 : 0,
    quotesValue,
    acceptedQuotesValue,
    conversionRate: filteredQuotes.length > 0
      ? (filteredQuotes.filter(q => q.status === "accepted").length / filteredQuotes.length) * 100
      : 0,
    revenueTrend: collectionChange(totalRevenue, previousPeriodRevenue),
    activeProjects: projects.filter(p => p.status === "active" || p.status === "on_hold").length,
    completedProjects: projects.filter(p => p.status === "completed").length,
    billableHours: Math.round(filteredTimeLogs.filter(log => log.billable !== false).reduce((sum, log) => sum + (log.hours || 0), 0) * 100) / 100,
    expenseGstTotal: filteredExpenses.reduce((sum, e) => sum + toCents(e.gstAmount || 0), 0) / 100,
  }

  const categoryTotals = new Map<string, number>()
  for (const expense of filteredExpenses) {
    const category = expense.category || "other"
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + toCents(expense.amount || 0))
  }
  const expensesByCategory = Array.from(categoryTotals, ([name, cents]) => ({ name, value: cents / 100 }))
    .sort((a, b) => b.value - a.value)

  const revenueByClient = new Map<string, { name: string; revenue: number; projects: number }>()
  const invoicesById = new Map(invoices.map(invoice => [invoice.$id, invoice]))
  const clientNames = new Map(clients.map(client => [client.$id, client.name]))
  for (const payment of filteredPayments) {
    const invoiceId = relationId(payment.invoice)
    const clientId = relationId(invoiceId ? invoicesById.get(invoiceId)?.client : null)
    if (!clientId) continue
    const existing = revenueByClient.get(clientId) ?? { name: clientNames.get(clientId) ?? "Client unavailable", revenue: 0, projects: 0 }
    existing.revenue += toCents(payment.amount || 0)
    revenueByClient.set(clientId, existing)
  }
  for (const project of projects) {
    const clientId = relationId(project.client)
    if (clientId && revenueByClient.has(clientId)) {
      revenueByClient.get(clientId)!.projects++
    }
  }
  const clientRevenue = Array.from(revenueByClient.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5)
    .map(row => ({ ...row, revenue: row.revenue / 100 }))

  const monthKey = (date: Date) => date.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
  const months = new Map<string, { month: string; revenue: number; expenses: number; profit: number }>()
  for (let i = 5; i >= 0; i--) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const key = monthKey(date)
    months.set(key, { month: key, revenue: 0, expenses: 0, profit: 0 })
  }
  for (const payment of payments) {
    const bucket = months.get(monthKey(new Date(payment.paymentDate)))
    if (bucket) bucket.revenue += toCents(payment.amount || 0)
  }
  for (const expense of expenses) {
    const bucket = months.get(monthKey(new Date(expense.expenseDate || expense.$createdAt || "")))
    if (bucket) bucket.expenses += toCents(expense.amount || 0)
  }
  const monthlyTrend = Array.from(months.values()).map(m => ({
    month: m.month,
    revenue: m.revenue / 100,
    expenses: m.expenses / 100,
    profit: (m.revenue - m.expenses) / 100,
  }))

  const invoiceStatus = INVOICE_STATUSES.map(status => {
    const rows = filteredInvoices.filter(invoice => invoice.status === status)
    return { status, count: rows.length, total: rows.reduce((sum, i) => sum + toCents(i.total || 0), 0) / 100 }
  }).filter(row => row.count > 0)

  const completed = filteredTasks.filter(t => t.status === "done").length
  const taskMetrics = {
    completed,
    inProgress: filteredTasks.filter(t => t.status === "in_progress").length,
    todo: filteredTasks.filter(t => t.status === "todo").length,
    overdue: filteredTasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== "done" && t.status !== "cancelled").length,
    total: filteredTasks.length,
    completionRate: filteredTasks.length > 0 ? (completed / filteredTasks.length) * 100 : 0,
  }

  const teamWorkload = staff.map(person => {
    const memberTasks = tasks.filter(t => t.assigneeId === person.userId)
    return {
      name: person.name.split(" ")[0],
      role: person.role,
      completed: memberTasks.filter(t => t.status === "done").length,
      inProgress: memberTasks.filter(t => t.status === "in_progress" || t.status === "todo").length,
      total: memberTasks.length,
    }
  }).filter(m => m.total > 0)

  // Receivables aging is a point-in-time snapshot as of `now`, not a period
  // flow: every non-draft/cancelled invoice with a credit-aware remaining
  // balance (settled payments + credit notes) is bucketed by days overdue.
  const agingBuckets = [
    { key: "current", label: "Current" },
    { key: "1_30", label: "1–30 days overdue" },
    { key: "31_60", label: "31–60 days overdue" },
    { key: "61_90", label: "61–90 days overdue" },
    { key: "90_plus", label: "90+ days overdue" },
  ]
  const agingByKey = new Map(agingBuckets.map(bucket => [bucket.key, { ...bucket, cents: 0, count: 0 }]))
  const settledByInvoice = new Map<string, number>()
  for (const payment of payments) {
    const invoiceId = relationId(payment.invoice)
    if (!invoiceId) continue
    settledByInvoice.set(invoiceId, (settledByInvoice.get(invoiceId) ?? 0) + settledCents([payment]))
  }
  const creditsByInvoice = new Map<string, number>()
  for (const credit of input.credits ?? []) {
    creditsByInvoice.set(credit.invoiceId, (creditsByInvoice.get(credit.invoiceId) ?? 0) + toCents(credit.amount || 0))
  }
  const todayMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  for (const invoice of invoices) {
    if (invoice.status === "draft" || invoice.status === "cancelled") continue
    const remaining = toCents(invoice.total || 0) - (settledByInvoice.get(invoice.$id) ?? 0) - (creditsByInvoice.get(invoice.$id) ?? 0)
    if (remaining <= 0) continue
    const dueMs = invoice.dueDate ? Date.parse(`${invoice.dueDate.slice(0, 10)}T00:00:00.000Z`) : NaN
    const daysOverdue = Number.isFinite(dueMs) ? Math.floor((todayMs - dueMs) / 86400000) : 0
    const key = daysOverdue <= 0 ? "current" : daysOverdue <= 30 ? "1_30" : daysOverdue <= 60 ? "31_60" : daysOverdue <= 90 ? "61_90" : "90_plus"
    const bucket = agingByKey.get(key)!
    bucket.cents += remaining
    bucket.count++
  }
  const receivablesAging = agingBuckets.map(bucket => {
    const row = agingByKey.get(bucket.key)!
    return { key: bucket.key, label: bucket.label, amount: row.cents / 100, count: row.count }
  })

  // Client P&L for the selected period: cash payments (`amount` only, the
  // same basis as clientRevenue) less expenses allocated via their project.
  // Rows with no resolvable client collect under "Unassigned" so the client
  // rows still reconcile to the period totals.
  const projectsById = new Map(projects.map(project => [project.$id, project]))
  const profitByKey = new Map<string, { clientId: string | null; name: string; revenueCents: number; expensesCents: number }>()
  const profitRowFor = (clientId: string | null) => {
    const key = clientId ?? "__unassigned__"
    const existing = profitByKey.get(key) ?? {
      clientId,
      name: clientId ? (clientNames.get(clientId) ?? "Client unavailable") : "Unassigned",
      revenueCents: 0,
      expensesCents: 0,
    }
    profitByKey.set(key, existing)
    return existing
  }
  for (const payment of filteredPayments) {
    const invoiceId = relationId(payment.invoice)
    const clientId = invoiceId ? relationId(invoicesById.get(invoiceId)?.client) : null
    profitRowFor(clientId).revenueCents += toCents(payment.amount || 0)
  }
  for (const expense of filteredExpenses) {
    const project = expense.projectId ? projectsById.get(expense.projectId) : undefined
    const clientId = project ? relationId(project.client) : null
    profitRowFor(clientId).expensesCents += toCents(expense.amount || 0)
  }
  const clientProfit = Array.from(profitByKey.values())
    .sort((a, b) => b.revenueCents - a.revenueCents || (b.revenueCents - b.expensesCents) - (a.revenueCents - a.expensesCents) || a.name.localeCompare(b.name))
    .slice(0, 10)
    .map(row => ({
      clientId: row.clientId,
      name: row.name,
      revenue: row.revenueCents / 100,
      expenses: row.expensesCents / 100,
      profit: (row.revenueCents - row.expensesCents) / 100,
    }))

  const timestamps = [...projects, ...invoices, ...expenses, ...quotations, ...tasks]
    .map(doc => new Date(doc.$updatedAt ?? doc.$createdAt ?? "").getTime())
    .filter(time => Number.isFinite(time))
  // Loop, not Math.max(...): spreading a row-sized array throws RangeError
  // around ~200k entries and would wedge the overview permanently.
  const lastUpdatedMs = timestamps.reduce((max, value) => Math.max(max, value), 0) || null

  return {
    range,
    paymentsAvailable: input.paymentsAvailable,
    lastUpdated: lastUpdatedMs === null ? null : new Date(lastUpdatedMs).toISOString(),
    expenseTransactions: filteredExpenses.length,
    projectsTotal: projects.length,
    clientsTotal: clients.length,
    overviewMetrics,
    expensesByCategory,
    clientRevenue,
    monthlyTrend,
    invoiceStatus,
    taskMetrics,
    teamWorkload,
    receivablesAging,
    clientProfit,
  }
}
