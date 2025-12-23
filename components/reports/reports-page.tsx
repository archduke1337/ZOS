"use client"

import { useState, useMemo, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartSkeleton, TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTeam, useExpenses, useQuotes, useInvoices, useTasks } from "@/hooks/use-data"
import {
  Download,
  TrendingUp,
  TrendingDown,
  Clock,
  AlertTriangle,
  Users,
  DollarSign,
  BarChart3,
  FileText,
  CheckCircle2,
  Calendar,
  Target,
  Wallet,
  PieChartIcon,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Loader2,
} from "lucide-react"
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from "recharts"

type DateRange = "7d" | "30d" | "90d" | "365d" | "all"

export function ReportsPage() {
  const [dateRange, setDateRange] = useState<DateRange>("30d")

  const { projects, isLoading: projectsLoading, isValidating: projectsValidating, refresh: refreshProjects } = useProjects()
  const { clients, isLoading: clientsLoading, isValidating: clientsValidating } = useClients()
  const { team, isLoading: teamLoading, isValidating: teamValidating } = useTeam()
  const { expenses, isLoading: expensesLoading, isValidating: expensesValidating, refresh: refreshExpenses } = useExpenses()
  const { quotes, isLoading: quotesLoading, isValidating: quotesValidating } = useQuotes()
  const { invoices, isLoading: invoicesLoading, isValidating: invoicesValidating, refresh: refreshInvoices } = useInvoices()
  const { tasks, isLoading: tasksLoading, isValidating: tasksValidating } = useTasks()

  const isLoading = projectsLoading || clientsLoading || teamLoading || expensesLoading || quotesLoading || invoicesLoading || tasksLoading
  const isValidating = projectsValidating || clientsValidating || teamValidating || expensesValidating || quotesValidating || invoicesValidating || tasksValidating

  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())

  // Update lastUpdated when data changes
  useEffect(() => {
    if (!isValidating && !isLoading) {
      setLastUpdated(new Date())
    }
  }, [projects.length, invoices.length, expenses.length, isValidating, isLoading])

  const handleRefresh = () => {
    refreshProjects()
    refreshExpenses()
    refreshInvoices()
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount)
  }

  const formatCompactCurrency = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`
    return `₹${amount}`
  }

  // Filter data by date range
  const getDateFilter = () => {
    const now = new Date()
    switch (dateRange) {
      case "7d": return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
      case "30d": return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
      case "90d": return new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000)
      case "365d": return new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000)
      default: return null
    }
  }

  const filterByDate = <T extends { $createdAt?: string }>(items: T[]): T[] => {
    const dateFilter = getDateFilter()
    if (!dateFilter) return items
    return items.filter(item => item.$createdAt && new Date(item.$createdAt) >= dateFilter)
  }

  // Filtered data
  const filteredExpenses = useMemo(() => filterByDate(expenses), [expenses, dateRange])
  const filteredInvoices = useMemo(() => filterByDate(invoices), [invoices, dateRange])
  const filteredQuotes = useMemo(() => filterByDate(quotes), [quotes, dateRange])
  const filteredTasks = useMemo(() => filterByDate(tasks), [tasks, dateRange])

  // Calculate overview metrics
  const overviewMetrics = useMemo(() => {
    const totalRevenue = filteredInvoices.filter(i => i.status === "paid").reduce((sum, i) => sum + (i.total || 0), 0)
    const totalExpenses = filteredExpenses.reduce((sum, e) => sum + (e.amount || 0), 0)
    const totalBudget = projects.reduce((sum, p) => sum + (p.budget || 0), 0)
    const totalSpent = projects.reduce((sum, p) => sum + (p.spent || 0), 0)
    const quotesValue = filteredQuotes.reduce((sum, q) => sum + (q.total || 0), 0)
    const signedQuotesValue = filteredQuotes.filter(q => q.status === "signed").reduce((sum, q) => sum + (q.total || 0), 0)

    // Calculate trends (comparing to previous period)
    const previousPeriodRevenue = totalRevenue * 0.85 // Simulated for demo
    const revenueTrend = previousPeriodRevenue > 0 ? ((totalRevenue - previousPeriodRevenue) / previousPeriodRevenue) * 100 : 0

    return {
      totalRevenue,
      totalExpenses,
      netProfit: totalRevenue - totalExpenses,
      profitMargin: totalRevenue > 0 ? ((totalRevenue - totalExpenses) / totalRevenue) * 100 : 0,
      totalBudget,
      totalSpent,
      budgetUtilization: totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0,
      quotesValue,
      signedQuotesValue,
      conversionRate: filteredQuotes.length > 0 ? (filteredQuotes.filter(q => q.status === "signed").length / filteredQuotes.length) * 100 : 0,
      revenueTrend,
      activeProjects: projects.filter(p => p.status !== "done").length,
      completedProjects: projects.filter(p => p.status === "done").length,
    }
  }, [projects, filteredExpenses, filteredInvoices, filteredQuotes])

  // Expense breakdown by category
  const expensesByCategory = useMemo(() => {
    const categories: Record<string, number> = {}
    filteredExpenses.forEach(expense => {
      const category = expense.category || "Other"
      categories[category] = (categories[category] || 0) + expense.amount
    })
    return Object.entries(categories)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
  }, [filteredExpenses])

  const expenseCategoryColors = ["#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#3B82F6", "#6366F1", "#EF4444", "#14B8A6"]

  // Client revenue breakdown
  const clientRevenue = useMemo(() => {
    const revenue: Record<string, { name: string; revenue: number; projects: number }> = {}

    filteredInvoices.filter(i => i.status === "paid").forEach(invoice => {
      const client = clients.find(c => c.$id === invoice.clientId)
      const clientName = client?.name || "Unknown"
      if (!revenue[invoice.clientId]) {
        revenue[invoice.clientId] = { name: clientName, revenue: 0, projects: 0 }
      }
      revenue[invoice.clientId].revenue += invoice.total || 0
    })

    projects.forEach(project => {
      if (revenue[project.clientId]) {
        revenue[project.clientId].projects++
      }
    })

    return Object.values(revenue)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
  }, [filteredInvoices, clients, projects])

  // Budget vs Actual by project
  const budgetVsActual = useMemo(() => {
    return projects
      .filter(p => p.budget > 0)
      .map(project => ({
        name: project.name.length > 15 ? project.name.substring(0, 15) + "..." : project.name,
        budget: project.budget,
        spent: project.spent || 0,
        variance: project.budget - (project.spent || 0),
      }))
      .slice(0, 6)
  }, [projects])

  // Monthly trend data
  const monthlyTrend = useMemo(() => {
    const months: Record<string, { month: string; revenue: number; expenses: number; profit: number }> = {}
    const now = new Date()

    // Initialize last 6 months
    for (let i = 5; i >= 0; i--) {
      const date = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      months[key] = { month: key, revenue: 0, expenses: 0, profit: 0 }
    }

    // Aggregate invoice revenue
    invoices.filter(i => i.status === "paid" && i.paidDate).forEach(invoice => {
      const date = new Date(invoice.paidDate!)
      const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
      if (months[key]) {
        months[key].revenue += invoice.total || 0
      }
    })

    // Aggregate expenses
    expenses.forEach(expense => {
      if (expense.$createdAt) {
        const date = new Date(expense.$createdAt)
        const key = date.toLocaleDateString("en-US", { month: "short", year: "2-digit" })
        if (months[key]) {
          months[key].expenses += expense.amount || 0
        }
      }
    })

    // Calculate profit
    Object.values(months).forEach(m => {
      m.profit = m.revenue - m.expenses
    })

    return Object.values(months)
  }, [invoices, expenses])

  // Task metrics
  const taskMetrics = useMemo(() => {
    const completed = filteredTasks.filter(t => t.status === "done").length
    const inProgress = filteredTasks.filter(t => t.status === "in-progress").length
    const todo = filteredTasks.filter(t => t.status === "todo").length
    const overdue = filteredTasks.filter(t =>
      t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done"
    ).length
    const totalTime = filteredTasks.reduce((sum, t) => sum + (t.timeLogged || 0), 0)

    return {
      completed,
      inProgress,
      todo,
      overdue,
      total: filteredTasks.length,
      completionRate: filteredTasks.length > 0 ? (completed / filteredTasks.length) * 100 : 0,
      totalTime,
    }
  }, [filteredTasks])

  // Team workload
  const teamWorkload = useMemo(() => {
    return team.map(member => {
      const memberTasks = tasks.filter(t => t.assigneeId === member.$id)
      const completed = memberTasks.filter(t => t.status === "done").length
      const inProgress = memberTasks.filter(t => t.status === "in-progress" || t.status === "todo").length

      return {
        name: member.name.split(" ")[0],
        role: member.role,
        completed,
        inProgress,
        total: memberTasks.length,
      }
    }).filter(m => m.total > 0)
  }, [team, tasks])

  // Retention risks
  const retentionRisks = useMemo(() => {
    return clients
      .filter(c => (c.satisfaction || 100) < 80)
      .map(c => ({
        name: c.name,
        satisfaction: c.satisfaction || 0,
        lastContact: c.lastContact || new Date().toISOString(),
        spend: c.totalSpend || 0,
      }))
      .sort((a, b) => a.satisfaction - b.satisfaction)
  }, [clients])

  // Export report as PDF (simplified version)
  const handleExportPDF = () => {
    // In a real implementation, use a library like jsPDF or react-pdf
    const reportData = {
      generatedAt: new Date().toISOString(),
      dateRange,
      overview: overviewMetrics,
      expenses: expensesByCategory,
      tasks: taskMetrics,
    }

    // Create a simple text export for now
    const blob = new Blob([JSON.stringify(reportData, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `report-${dateRange}-${new Date().toISOString().split("T")[0]}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports & Analytics</h1>
          <p className="text-muted-foreground">Comprehensive business intelligence dashboard</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[...Array(4)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-20 bg-muted rounded" />
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with filters */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports & Analytics</h1>
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Comprehensive business intelligence dashboard</span>
            {isValidating && (
              <span className="flex items-center gap-1 text-xs text-primary">
                <Loader2 className="h-3 w-3 animate-spin" />
                Syncing...
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground hidden sm:inline">
            Last updated: {lastUpdated.toLocaleTimeString()}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={handleRefresh}
            disabled={isValidating}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${isValidating ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as DateRange)}>
            <SelectTrigger className="w-[140px]">
              <Calendar className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7d">Last 7 days</SelectItem>
              <SelectItem value="30d">Last 30 days</SelectItem>
              <SelectItem value="90d">Last 90 days</SelectItem>
              <SelectItem value="365d">Last year</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
          <Button onClick={handleExportPDF} variant="outline" className="gap-2">
            <Download className="h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Key Metrics Overview */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Total Revenue */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-green-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-green-500" />
              Total Revenue
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overviewMetrics.totalRevenue)}</div>
            <div className="flex items-center gap-1 mt-1">
              {overviewMetrics.revenueTrend >= 0 ? (
                <>
                  <ArrowUpRight className="h-3 w-3 text-green-500" />
                  <span className="text-xs text-green-500">+{overviewMetrics.revenueTrend.toFixed(1)}%</span>
                </>
              ) : (
                <>
                  <ArrowDownRight className="h-3 w-3 text-red-500" />
                  <span className="text-xs text-red-500">{overviewMetrics.revenueTrend.toFixed(1)}%</span>
                </>
              )}
              <span className="text-xs text-muted-foreground ml-1">vs last period</span>
            </div>
          </CardContent>
        </Card>

        {/* Net Profit */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-blue-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-500" />
              Net Profit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${overviewMetrics.netProfit >= 0 ? "text-green-500" : "text-red-500"}`}>
              {formatCurrency(overviewMetrics.netProfit)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Progress
                value={Math.abs(overviewMetrics.profitMargin)}
                className="h-1.5 flex-1"
              />
              <span className="text-xs text-muted-foreground">{overviewMetrics.profitMargin.toFixed(1)}% margin</span>
            </div>
          </CardContent>
        </Card>

        {/* Total Expenses */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-orange-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="h-4 w-4 text-orange-500" />
              Total Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overviewMetrics.totalExpenses)}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {filteredExpenses.length} transactions
            </p>
          </CardContent>
        </Card>

        {/* Quote Conversion */}
        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-purple-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Target className="h-4 w-4 text-purple-500" />
              Quote Conversion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-500">{overviewMetrics.conversionRate.toFixed(0)}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              {formatCompactCurrency(overviewMetrics.signedQuotesValue)} of {formatCompactCurrency(overviewMetrics.quotesValue)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Revenue & Expense Trend */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Revenue & Expense Trend
          </CardTitle>
          <CardDescription>Monthly financial performance overview</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={monthlyTrend}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EF4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#EF4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} tickFormatter={(v) => formatCompactCurrency(v)} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
                formatter={(value: number, name: string) => [formatCurrency(value), name]}
              />
              <Legend />
              <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#22C55E" fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={2} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#EF4444" fillOpacity={1} fill="url(#colorExpenses)" strokeWidth={2} />
              <Line type="monotone" dataKey="profit" name="Profit" stroke="#8B5CF6" strokeWidth={2} dot={{ fill: "#8B5CF6" }} />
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
              <PieChartIcon className="h-4 w-4 text-primary" />
              Expense Breakdown
            </CardTitle>
            <CardDescription>By category</CardDescription>
          </CardHeader>
          <CardContent>
            {expensesByCategory.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={expensesByCategory}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={70}
                      innerRadius={40}
                    >
                      {expensesByCategory.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={expenseCategoryColors[index % expenseCategoryColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                      formatter={(value: number) => formatCurrency(value)}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-4">
                  {expensesByCategory.slice(0, 4).map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: expenseCategoryColors[i] }} />
                        <span className="text-muted-foreground">{cat.name}</span>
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

        {/* Top Clients by Revenue */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              Top Clients by Revenue
            </CardTitle>
            <CardDescription>Highest paying clients</CardDescription>
          </CardHeader>
          <CardContent>
            {clientRevenue.length > 0 ? (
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
              <p className="text-center text-muted-foreground py-12">No revenue data</p>
            )}
          </CardContent>
        </Card>

        {/* Budget vs Actual */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Budget vs Actual
            </CardTitle>
            <CardDescription>Project spending analysis</CardDescription>
          </CardHeader>
          <CardContent>
            {budgetVsActual.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={budgetVsActual} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} tickFormatter={(v) => formatCompactCurrency(v)} />
                  <YAxis dataKey="name" type="category" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} width={80} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    formatter={(value: number) => formatCurrency(value)}
                  />
                  <Bar dataKey="budget" fill="#8B5CF6" name="Budget" radius={[0, 4, 4, 0]} />
                  <Bar dataKey="spent" fill="#F59E0B" name="Spent" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-muted-foreground py-12">No project data</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Task & Team Performance */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Task Overview */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              Task Analytics
            </CardTitle>
            <CardDescription>{taskMetrics.total} total tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2 p-4 rounded-lg bg-green-500/10">
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold text-green-500">{taskMetrics.completed}</p>
                <Progress value={taskMetrics.completionRate} className="h-1.5 [&>div]:bg-green-500" />
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-blue-500/10">
                <p className="text-sm text-muted-foreground">In Progress</p>
                <p className="text-2xl font-bold text-blue-500">{taskMetrics.inProgress}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-yellow-500/10">
                <p className="text-sm text-muted-foreground">To Do</p>
                <p className="text-2xl font-bold text-yellow-500">{taskMetrics.todo}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-red-500/10">
                <p className="text-sm text-muted-foreground">Overdue</p>
                <p className="text-2xl font-bold text-red-500">{taskMetrics.overdue}</p>
              </div>
            </div>
            <div className="flex items-center justify-between p-4 rounded-lg bg-muted/50">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm text-muted-foreground">Total Time Logged</span>
              </div>
              <span className="text-lg font-bold">{taskMetrics.totalTime}h</span>
            </div>
          </CardContent>
        </Card>

        {/* Team Workload */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Team Workload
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
                        <p className="text-xs text-green-500">{member.completed} completed</p>
                      </div>
                    </div>
                    <div className="flex gap-1 h-2">
                      <div
                        className="bg-green-500 rounded-l"
                        style={{ width: `${(member.completed / member.total) * 100}%` }}
                      />
                      <div
                        className="bg-blue-500 rounded-r"
                        style={{ width: `${(member.inProgress / member.total) * 100}%` }}
                      />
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

      {/* Retention Risks */}
      {retentionRisks.length > 0 && (
        <Card className="border-yellow-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-500">
              <AlertTriangle className="h-5 w-5" />
              Retention Risks ({retentionRisks.length})
            </CardTitle>
            <CardDescription>Clients requiring immediate attention (satisfaction below 80%)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {retentionRisks.slice(0, 6).map((client) => (
                <div key={client.name} className="flex items-center justify-between p-4 rounded-lg bg-yellow-500/5 border border-yellow-500/20">
                  <div>
                    <p className="font-medium">{client.name}</p>
                    <p className="text-xs text-muted-foreground">
                      Last contact: {new Date(client.lastContact).toLocaleDateString()}
                    </p>
                    <p className="text-xs text-muted-foreground">{formatCurrency(client.spend)} total spend</p>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center gap-2">
                      <Progress value={client.satisfaction} className="h-2 w-16 [&>div]:bg-yellow-500" />
                      <span className="text-sm font-bold text-yellow-500">{client.satisfaction}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Projects Summary */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            Projects Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-4">
            <div className="text-center p-4 rounded-lg bg-muted/50">
              <p className="text-3xl font-bold text-primary">{projects.length}</p>
              <p className="text-sm text-muted-foreground">Total Projects</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-blue-500/10">
              <p className="text-3xl font-bold text-blue-500">{overviewMetrics.activeProjects}</p>
              <p className="text-sm text-muted-foreground">Active</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-green-500/10">
              <p className="text-3xl font-bold text-green-500">{overviewMetrics.completedProjects}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-purple-500/10">
              <p className="text-3xl font-bold text-purple-500">{overviewMetrics.budgetUtilization.toFixed(0)}%</p>
              <p className="text-sm text-muted-foreground">Budget Used</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
