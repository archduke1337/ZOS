"use client"

import { collectionChange } from "@/lib/finance/collections"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTeam, useExpenses, useQuotes, useInvoices, useTasks, useWorkspacePayments } from "@/hooks/use-data"
import type { Invoice, Expense, Task, Quotation, Project, Client, TeamMember } from "@/lib/appwrite/types"
import {
  Download, TrendingUp, Users, DollarSign,
  BarChart3, FileText, CheckCircle2, Calendar, Target, Wallet,
  PieChartIcon, RefreshCw, Loader2,
} from "lucide-react"
import {
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Line, PieChart, Pie, Cell,
  AreaChart, Area, Legend,
} from "recharts"

type DateRange = "7d" | "30d" | "90d" | "365d" | "all"

function filterByDate<T extends { $createdAt?: string }>(items: T[], dateFilter: Date | null): T[] {
  if (!dateFilter) return items
  return items.filter(item => item.$createdAt && new Date(item.$createdAt) >= dateFilter)
}

export function ReportsPage() {
  const [dateRange, setDateRange] = useState<DateRange>("30d")

  const { projects, isLoading: projectsLoading, isValidating: projectsValidating, refresh: refreshProjects } = useProjects()
  const { clients, isLoading: clientsLoading, isValidating: clientsValidating } = useClients()
  const { team, isLoading: teamLoading, isValidating: teamValidating } = useTeam()
  const { expenses, isLoading: expensesLoading, isValidating: expensesValidating, refresh: refreshExpenses } = useExpenses()
  const { quotes, isLoading: quotesLoading, isValidating: quotesValidating } = useQuotes()
  const { invoices, isLoading: invoicesLoading, isValidating: invoicesValidating, refresh: refreshInvoices } = useInvoices()
  const { payments, isLoading: paymentsLoading, isValidating: paymentsValidating, isError: paymentsError, refresh: refreshPayments } = useWorkspacePayments()
  const { tasks, isLoading: tasksLoading, isValidating: tasksValidating } = useTasks()

  const isLoading = projectsLoading || clientsLoading || teamLoading || expensesLoading || quotesLoading || invoicesLoading || tasksLoading || paymentsLoading
  const isValidating = projectsValidating || clientsValidating || teamValidating || expensesValidating || quotesValidating || invoicesValidating || tasksValidating || paymentsValidating

  // Derived from the newest document timestamp so it stays render-pure.
  const lastUpdated = useMemo(() => {
    const timestamps = [...projects, ...invoices, ...expenses, ...quotes, ...tasks]
      .map((doc) => new Date(doc.$updatedAt ?? doc.$createdAt).getTime())
      .filter((time) => Number.isFinite(time))
    return timestamps.length > 0 ? new Date(Math.max(...timestamps)) : null
  }, [projects, invoices, expenses, quotes, tasks])

  const handleRefresh = () => { refreshProjects(); refreshExpenses(); refreshInvoices(); refreshPayments() }

  const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount)

  const formatCompactCurrency = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`
    return `₹${amount}`
  }

  const period = useMemo(() => {
    if (dateRange === "all") return null
    const days = Number.parseInt(dateRange)
    const end = new Date()
    end.setUTCHours(0, 0, 0, 0)
    end.setUTCDate(end.getUTCDate() + 1)
    const start = new Date(end)
    start.setUTCDate(start.getUTCDate() - days)
    const previousStart = new Date(start)
    previousStart.setUTCDate(previousStart.getUTCDate() - days)
    return { start, end, previousStart }
  }, [dateRange])

  const dateFilter = period?.start ?? null
  const filteredExpenses = useMemo(() => expenses.filter(expense => !period
    || (new Date(expense.expenseDate || expense.$createdAt) >= period.start && new Date(expense.expenseDate || expense.$createdAt) < period.end)), [expenses, period])
  const filteredInvoices = useMemo(() => invoices.filter(invoice => !period
    || (new Date(invoice.issueDate) >= period.start && new Date(invoice.issueDate) < period.end)), [invoices, period])
  const filteredQuotes = useMemo(() => filterByDate(quotes, dateFilter), [quotes, dateFilter])
  const filteredTasks = useMemo(() => filterByDate(tasks, dateFilter), [tasks, dateFilter])
  const filteredPayments = useMemo(() => payments.filter(payment => !period || (
    new Date(payment.paymentDate) >= period.start && new Date(payment.paymentDate) < period.end
  )), [payments, period])

  // ── Overview Metrics ──────────────────────────────────────────────────

  const overviewMetrics = useMemo(() => {
    const totalRevenue = filteredPayments.reduce((sum, payment) => sum + Math.round(payment.amount * 100), 0) / 100
    const totalExpenses = filteredExpenses.reduce((sum: number, e: Expense) => sum + (e.amount || 0), 0)
    const quotesValue = filteredQuotes.reduce((sum: number, q: Quotation) => sum + (q.total || 0), 0)
    const acceptedQuotesValue = filteredQuotes
      .filter((q: Quotation) => q.status === "accepted")
      .reduce((sum: number, q: Quotation) => sum + (q.total || 0), 0)

    const previousPeriodRevenue = period ? payments.reduce((sum, payment) => {
      const date = new Date(payment.paymentDate)
      return date >= period.previousStart && date < period.start ? sum + Math.round(payment.amount * 100) : sum
    }, 0) / 100 : 0
    const revenueTrend = collectionChange(totalRevenue, previousPeriodRevenue)

    return {
      totalRevenue,
      totalExpenses,
      netProfit: totalRevenue - totalExpenses,
      profitMargin: totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue) * 100 : 0,
      quotesValue,
      acceptedQuotesValue,
      conversionRate: filteredQuotes.length > 0
        ? (filteredQuotes.filter((q: Quotation) => q.status === "accepted").length / filteredQuotes.length) * 100
        : 0,
      revenueTrend,
      activeProjects: projects.filter((p: Project) => p.status === "active").length,
      completedProjects: projects.filter((p: Project) => p.status === "completed").length,
    }
  }, [projects, filteredExpenses, filteredPayments, filteredQuotes, payments, period])

  // ── Expense Breakdown ─────────────────────────────────────────────────

  const expensesByCategory = useMemo(() => {
    const categories: Record<string, number> = {}
    filteredExpenses.forEach((expense: Expense) => {
      const category = expense.category || "other"
      categories[category] = (categories[category] || 0) + expense.amount
    })
    return Object.entries(categories)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [filteredExpenses])

  const expenseCategoryColors = ["#555555", "#999999", "#777777", "#bbbbbb", "#444444", "#aaaaaa", "#888888"]

  // ── Client Revenue ────────────────────────────────────────────────────

  const clientRevenue = useMemo(() => {
    const revenue: Record<string, { name: string; revenue: number; projects: number }> = {}

    const invoicesById = new Map(invoices.map(invoice => [invoice.$id, invoice]))
    for (const payment of filteredPayments) {
      const invoiceId = relationId(payment.invoice)
      const clientId = relationId(invoiceId && invoicesById.get(invoiceId)?.client)
      if (!clientId) continue
      const client = clients.find((c: Client) => c.$id === clientId)
      if (!revenue[clientId]) revenue[clientId] = { name: client?.name ?? "Client unavailable", revenue: 0, projects: 0 }
      revenue[clientId].revenue += payment.amount
    }

    projects.forEach((project: Project) => {
      const clientId = relationId(project.client)
      if (clientId && revenue[clientId]) {
        revenue[clientId].projects++
      }
    })

    return Object.values(revenue).sort((a, b) => b.revenue - a.revenue).slice(0, 5)
  }, [filteredPayments, invoices, clients, projects])

  // ── Monthly Trend ─────────────────────────────────────────────────────

  const monthlyTrend = useMemo(() => {
    const months: Record<string, { month: string; revenue: number; expenses: number; profit: number }> = {}
    const now = new Date()

    for (let i = 5; i >= 0; i--) {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
      const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
      months[key] = { month: key, revenue: 0, expenses: 0, profit: 0 }
    }

    payments.forEach(payment => {
      const date = new Date(payment.paymentDate)
      const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
      if (months[key]) months[key].revenue += payment.amount
    })

    expenses.forEach((expense: Expense) => {
      const date = new Date(expense.expenseDate || expense.$createdAt)
      const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })
      if (months[key]) months[key].expenses += expense.amount || 0
    })

    Object.values(months).forEach(m => { m.profit = m.revenue - m.expenses })
    return Object.values(months)
  }, [payments, expenses])

  // ── Task Metrics ──────────────────────────────────────────────────────

  const taskMetrics = useMemo(() => {
    const completed = filteredTasks.filter((t: Task) => t.status === "done").length
    const inProgress = filteredTasks.filter((t: Task) => t.status === "in_progress").length
    const todo = filteredTasks.filter((t: Task) => t.status === "todo").length
    const overdue = filteredTasks.filter((t: Task) =>
      t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done" && t.status !== "cancelled"
    ).length

    return {
      completed,
      inProgress,
      todo,
      overdue,
      total: filteredTasks.length,
      completionRate: filteredTasks.length > 0 ? (completed / filteredTasks.length) * 100 : 0,
    }
  }, [filteredTasks])

  // ── Team Workload ─────────────────────────────────────────────────────

  const teamWorkload = useMemo(() => {
    return team.map((member: TeamMember) => {
      const memberTasks = tasks.filter((t: Task) => t.assigneeId === member.userId)
      const completed = memberTasks.filter((t: Task) => t.status === "done").length
      const inProgress = memberTasks.filter((t: Task) => t.status === "in_progress" || t.status === "todo").length

      return {
        name: (member.userName || "").split(" ")[0],
        role: member.role,
        completed,
        inProgress,
        total: memberTasks.length,
      }
    }).filter(m => m.total > 0)
  }, [team, tasks])

  // ── Export ────────────────────────────────────────────────────────────

  const exportReport = () => {
    const reportData = {
      generatedAt: new Date().toISOString(),
      dateRange,
      overview: overviewMetrics,
      expenses: expensesByCategory,
      tasks: taskMetrics,
    }
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `report-${dateRange}-${new Date().toISOString().split("T")[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  // ── Loading ───────────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Reports" description="Billing, expenses, and project activity." />
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6"><div className="h-20 bg-muted rounded" /></CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ChartSkeleton /><ChartSkeleton /><ChartSkeleton />
        </div>
      </div>
    )
  }

  // ── Render ────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Reports" description="Billing, expenses, and project activity." />
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Comprehensive business intelligence dashboard</span>
            {isValidating && (
              <span className="flex items-center gap-1 text-xs text-primary">
                <Loader2 className="h-3 w-3 animate-spin" /> Syncing...
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Last updated: {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}
          </span>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={isValidating}>
            <RefreshCw className={`h-4 w-4 mr-2 ${isValidating ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRange)}>
            <SelectTrigger className="w-36">
              <Calendar className="h-4 w-4 mr-2" /><SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="90d">Last 90 days</SelectItem>
              <SelectItem value="365d">Last year</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={exportReport} disabled={!!paymentsError} variant="outline" className="gap-2">
            <Download className="h-4 w-4" /> Export JSON
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-neutral-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-neutral-500" /> Payments received
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{paymentsError ? "Unavailable" : formatCurrency(overviewMetrics.totalRevenue)}</div>
            {!paymentsError && overviewMetrics.revenueTrend !== null && (
              <p className="mt-1 text-xs text-muted-foreground">
                {overviewMetrics.revenueTrend > 0 ? "+" : ""}{overviewMetrics.revenueTrend.toFixed(1)}% vs previous period
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-neutral-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-neutral-500" /> Payments less expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${overviewMetrics.netProfit >= 0 ? "text-neutral-500" : "text-neutral-500"}`}>
              {paymentsError ? "Unavailable" : formatCurrency(overviewMetrics.netProfit)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Progress value={Math.abs(overviewMetrics.profitMargin)} className="h-1.5 flex-1" />
              <span className="text-xs text-muted-foreground">{paymentsError ? "—" : `${overviewMetrics.profitMargin.toFixed(1)}% of payments`}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-neutral-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="h-4 w-4 text-neutral-500" /> Total Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overviewMetrics.totalExpenses)}</div>
            <p className="text-xs text-muted-foreground mt-1">{filteredExpenses.length} transactions</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-neutral-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Target className="h-4 w-4 text-neutral-500" /> Quote Conversion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-neutral-500">{overviewMetrics.conversionRate.toFixed(0)}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              {formatCompactCurrency(overviewMetrics.acceptedQuotesValue)} of {formatCompactCurrency(overviewMetrics.quotesValue)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Payments and expenses */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" /> Payments and expenses
          </CardTitle>
          <CardDescription>Last six calendar months (UTC)</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={paymentsError ? [] : monthlyTrend}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#555555" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#555555" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#888888" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#888888" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
              <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v) => formatCompactCurrency(v)} />
              <Tooltip
                contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }}
                formatter={(value: number, name: string) => [formatCurrency(value), name]}
              />
              <Legend />
              <Area type="monotone" dataKey="revenue" name="Payments received" stroke="#555555" fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={2} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#888888" fillOpacity={1} fill="url(#colorExpenses)" strokeWidth={2} />
              <Line type="monotone" dataKey="profit" name="Payments less expenses" stroke="#555555" strokeWidth={2} dot={{ fill: "#555555" }} />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Charts Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Expense Breakdown */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <PieChartIcon className="h-4 w-4 text-primary" /> Expense Breakdown
            </CardTitle>
            <CardDescription>By category</CardDescription>
          </CardHeader>
          <CardContent>
            {expensesByCategory.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={expensesByCategory} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} innerRadius={40}>
                      {expensesByCategory.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={expenseCategoryColors[index % expenseCategoryColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-4">
                  {expensesByCategory.slice(0, 4).map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: expenseCategoryColors[i] }} />
                        <span className="text-muted-foreground capitalize">{cat.name.replace("_", " ")}</span>
                      </div>
                      <span className="font-medium">{formatCompactCurrency(cat.value)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-12">No expenses recorded</p>
            )}
          </CardContent>
        </Card>

        {/* Top clients by payments */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" /> Top clients by payments
            </CardTitle>
            <CardDescription>Based on recorded payments</CardDescription>
          </CardHeader>
          <CardContent>
            {!paymentsError && clientRevenue.length > 0 ? (
              <div className="space-y-4">
                {clientRevenue.map((client, i) => (
                  <div key={client.name} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                          {i + 1}
                        </div>
                        <span className="font-medium text-sm">{client.name}</span>
                      </div>
                      <span className="text-sm font-bold">{formatCompactCurrency(client.revenue)}</span>
                    </div>
                    <Progress value={(client.revenue / clientRevenue[0].revenue) * 100} className="h-1.5" />
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-12">{paymentsError ? "Payments unavailable" : "No recorded payments"}</p>
            )}
          </CardContent>
        </Card>

        {/* Invoice Status */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" /> Invoice Status
            </CardTitle>
            <CardDescription>Payment tracking</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {(["paid", "sent", "partially_paid", "overdue", "draft", "cancelled"] as const).map((status) => {
                const count = filteredInvoices.filter((i: Invoice) => i.status === status).length
                const total = filteredInvoices.filter((i: Invoice) => i.status === status)
                  .reduce((s: number, i: Invoice) => s + i.total, 0)
                if (count === 0) return null
                const colors: Record<string, string> = {
                  paid: "bg-neutral-500", sent: "bg-neutral-500", partially_paid: "bg-neutral-500",
                  overdue: "bg-neutral-500", draft: "bg-gray-400", cancelled: "bg-gray-300",
                }
                return (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${colors[status]}`} />
                      <span className="capitalize">{status.replace("_", " ")}</span>
                      <Badge variant="secondary" className="text-xs">{count}</Badge>
                    </div>
                    <span className="font-medium">{formatCompactCurrency(total)}</span>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Task & Team Performance */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" /> Task Analytics
            </CardTitle>
            <CardDescription>{taskMetrics.total} total tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 p-4 rounded-lg bg-neutral-500/10">
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold text-neutral-500">{taskMetrics.completed}</p>
                <Progress value={taskMetrics.completionRate} className="h-1.5 [&>div]:bg-neutral-500" />
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-neutral-500/10">
                <p className="text-sm text-muted-foreground">In Progress</p>
                <p className="text-2xl font-bold text-neutral-500">{taskMetrics.inProgress}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-neutral-500/10">
                <p className="text-sm text-muted-foreground">To Do</p>
                <p className="text-2xl font-bold text-neutral-500">{taskMetrics.todo}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-neutral-500/10">
                <p className="text-sm text-muted-foreground">Overdue</p>
                <p className="text-2xl font-bold text-neutral-500">{taskMetrics.overdue}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" /> Team Workload
            </CardTitle>
            <CardDescription>Task distribution by team member</CardDescription>
          </CardHeader>
          <CardContent>
            {teamWorkload.length > 0 ? (
              <div className="space-y-4">
                {teamWorkload.map((member) => (
                  <div key={member.name} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{member.name}</p>
                        <p className="text-xs text-muted-foreground">{member.role}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium">{member.total} tasks</p>
                        <p className="text-xs text-neutral-500">{member.completed} completed</p>
                      </div>
                    </div>
                    <div className="flex gap-1 h-2">
                      {member.total > 0 && (
                        <>
                          <div className="bg-neutral-500 rounded-l" style={{ width: `${(member.completed / member.total) * 100}%` }} />
                          <div className="bg-neutral-500 rounded-r" style={{ width: `${(member.inProgress / member.total) * 100}%` }} />
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-12">No team workload data</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Projects Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" /> Projects Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="text-center p-4 rounded-lg bg-muted/50">
              <p className="text-3xl font-bold text-primary">{projects.length}</p>
              <p className="text-sm text-muted-foreground">Total Projects</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-neutral-500/10">
              <p className="text-3xl font-bold text-neutral-500">{overviewMetrics.activeProjects}</p>
              <p className="text-sm text-muted-foreground">Active</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-neutral-500/10">
              <p className="text-3xl font-bold text-neutral-500">{overviewMetrics.completedProjects}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-neutral-500/10">
              <p className="text-3xl font-bold text-neutral-500">{clients.length}</p>
              <p className="text-sm text-muted-foreground">Total Clients</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
