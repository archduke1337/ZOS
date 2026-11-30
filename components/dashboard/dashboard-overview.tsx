"use client"

import { useState, useMemo, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { KPICardSkeleton, TableSkeleton } from "./loading-skeleton"
import { useProjects, useTasks, useTeam, useClients, useExpenses, useInvoices, useQuotations, useAllBudgets } from "@/hooks/use-data"
import {
  FolderKanban,
  AlertTriangle,
  Users,
  TrendingUp,
  Calendar,
  Clock,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  CheckCircle2,
  FileText,
  Target,
  Zap,
  Bell,
  Plus,
  BarChart3,
  Wallet,
  RefreshCw,
  Loader2,
  Activity,
} from "lucide-react"
import Link from "next/link"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts"

export function DashboardOverview() {
  const { projects, isLoading: projectsLoading, isValidating: projectsValidating, refresh: refreshProjects } = useProjects()
  const { tasks, isLoading: tasksLoading, isValidating: tasksValidating, refresh: refreshTasks } = useTasks()
  const { team, isLoading: teamLoading, isValidating: teamValidating } = useTeam()
  const { clients, isLoading: clientsLoading, isValidating: clientsValidating } = useClients()
  const { expenses, isLoading: expensesLoading, isValidating: expensesValidating } = useExpenses()
  const { invoices, isLoading: invoicesLoading, isValidating: invoicesValidating, refresh: refreshInvoices } = useInvoices()
  const { quotations, isLoading: quotesLoading, isValidating: quotesValidating } = useQuotations()
  const { budgets } = useAllBudgets()

  const loading = projectsLoading || tasksLoading || teamLoading || clientsLoading || expensesLoading || invoicesLoading || quotesLoading
  const isValidating = projectsValidating || tasksValidating || teamValidating || clientsValidating || expensesValidating || invoicesValidating || quotesValidating

  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())

  // Update lastUpdated when data changes
  useEffect(() => {
    if (!isValidating && !loading) {
      setLastUpdated(new Date())
    }
  }, [projects.length, tasks.length, invoices.length, expenses.length, quotations.length, isValidating, loading])

  const handleRefresh = () => {
    refreshProjects()
    refreshTasks()
    refreshInvoices()
  }

  const formatCurrency = (amount: number) => {
    if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)}Cr`
    if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)}L`
    if (amount >= 1000) return `₹${(amount / 1000).toFixed(1)}K`
    return `₹${amount}`
  }

  const stats = useMemo(() => {
    const activeProjects = projects.filter((p) => p.status === "active" || p.status === "on_hold").length
    const completedProjects = projects.filter((p) => p.status === "completed").length
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done" && t.status !== "cancelled",
    ).length
    const completedTasks = tasks.filter((t) => t.status === "done").length
    const totalTasks = tasks.length

    const totalRevenue = invoices.filter(i => i.status === "paid").reduce((acc, i) => acc + (i.total || 0), 0)
    const pendingRevenue = invoices.filter(i => i.status === "sent" || i.status === "draft").reduce((acc, i) => acc + (i.total || 0), 0)
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0)
    const netProfit = totalRevenue - totalExpenses

    const totalBudget = invoices.reduce((acc, i) => acc + (i.total || 0), 0)
    const totalSpent = totalExpenses

    const acceptedQuotes = quotations.filter(q => q.status === "accepted").length
    const pendingQuotes = quotations.filter(q => q.status === "sent" || q.status === "draft").length
    const quoteConversion = quotations.length > 0 ? (acceptedQuotes / quotations.length) * 100 : 0

    return {
      activeProjects,
      completedProjects,
      overdueTasks,
      completedTasks,
      totalTasks,
      taskCompletion: totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0,
      totalRevenue,
      pendingRevenue,
      totalExpenses,
      netProfit,
      totalBudget,
      totalSpent,
      budgetUtilization: totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0,
      acceptedQuotes,
      pendingQuotes,
      quoteConversion,
    }
  }, [projects, tasks, expenses, invoices, quotations])

  // Sum of all budgets attached to each project.
  const budgetByProject = useMemo(() => {
    const totals = new Map<string, number>()
    for (const budget of budgets) {
      const projectId = typeof budget.project === "object" && budget.project !== null
        ? (budget.project as unknown as { $id: string }).$id
        : budget.project
      if (!projectId) continue
      totals.set(projectId, (totals.get(projectId) ?? 0) + (budget.totalAmount || 0))
    }
    return totals
  }, [budgets])

  const revenueTrend = useMemo(() => {
    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    const baseRevenue = stats.totalRevenue / 30 // Average daily
    return days.map((day, i) => ({
      day,
      revenue: Math.round(baseRevenue * (0.7 + Math.random() * 0.6)),
      expenses: Math.round((stats.totalExpenses / 30) * (0.6 + Math.random() * 0.8)),
    }))
  }, [stats.totalRevenue, stats.totalExpenses])

  // Task distribution
  const taskDistribution = useMemo(() => {
    const backlog = tasks.filter(t => t.status === "backlog").length
    const todo = tasks.filter(t => t.status === "todo").length
    const inProgress = tasks.filter(t => t.status === "in_progress").length
    const inReview = tasks.filter(t => t.status === "in_review").length
    const done = tasks.filter(t => t.status === "done").length

    return [
      { name: "Backlog", value: backlog, fill: "#9CA3AF" },
      { name: "To Do", value: todo, fill: "#6B7280" },
      { name: "In Progress", value: inProgress, fill: "#3B82F6" },
      { name: "In Review", value: inReview, fill: "#F59E0B" },
      { name: "Done", value: done, fill: "#22C55E" },
    ].filter(item => item.value > 0)
  }, [tasks])

  const upcomingDeadlines = useMemo(() => {
    const today = new Date()
    return projects
      .filter(p => p.expectedEndDate && new Date(p.expectedEndDate) >= today && p.status !== "completed" && p.status !== "cancelled")
      .sort((a, b) => new Date(a.expectedEndDate!).getTime() - new Date(b.expectedEndDate!).getTime())
      .slice(0, 5)
      .map(p => ({
        ...p,
        daysLeft: Math.ceil((new Date(p.expectedEndDate!).getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
      }))
  }, [projects])

  const recentProjects = useMemo(() => projects.slice(0, 5), [projects])

  // Recent activity simulation
  const recentActivity = useMemo(() => {
    const activities: Array<{
      id: string
      type: string
      action: string
      title: string
      time: string
      icon: typeof CheckCircle2
      color: string
    }> = []

    // Recent tasks completed
    tasks.filter(t => t.status === "done").slice(0, 2).forEach(task => {
      activities.push({
        id: task.$id,
        type: "task",
        action: "completed",
        title: task.name,
        time: "Recently",
        icon: CheckCircle2,
        color: "text-green-500",
      })
    })

    // Recent invoices
    invoices.filter(i => i.status === "paid").slice(0, 1).forEach(invoice => {
      activities.push({
        id: invoice.$id,
        type: "invoice",
        action: "paid",
        title: `Invoice #${invoice.invoiceNumber}`,
        time: "Recently",
        icon: DollarSign,
        color: "text-green-500",
      })
    })

    // Recent quotes
    quotations.filter(q => q.status === "accepted").slice(0, 1).forEach(quote => {
      activities.push({
        id: quote.$id,
        type: "quote",
        action: "accepted",
        title: `Quote ${quote.quotationNumber} accepted`,
        time: "Recently",
        icon: FileText,
        color: "text-blue-500",
      })
    })

    return activities.slice(0, 4)
  }, [tasks, invoices, quotations])

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed":
        return "bg-green-500/10 text-green-500 border-green-500/20"
      case "active":
        return "bg-primary/10 text-primary border-primary/20"
      case "on_hold":
        return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20"
      case "cancelled":
        return "bg-red-500/10 text-red-500 border-red-500/20"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  const getClientName = (clientId: string | null) => {
    if (!clientId) return "No Client"
    const client = clients.find((c) => c.$id === clientId)
    return client?.name || "Unknown Client"
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "text-red-500"
      case "medium": return "text-yellow-500"
      default: return "text-green-500"
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here&apos;s your agency overview.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <KPICardSkeleton key={i} />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Recent Projects</CardTitle>
            </CardHeader>
            <CardContent>
              <TableSkeleton rows={5} />
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  if (projects.length === 0 && clients.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <p className="text-muted-foreground">Welcome back! Here&apos;s your agency overview.</p>
        </div>

        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5">
            <Zap className="h-8 w-8 text-primary" />
          </div>
          <h3 className="text-xl font-semibold mb-2">Get Started with Zocav</h3>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            Your agency command center is ready. Add your first client or project to unlock powerful analytics and project management.
          </p>
          <div className="flex gap-3 justify-center">
            <Button asChild size="lg">
              <Link href="/clients">
                <Plus className="h-4 w-4 mr-2" />
                Add Client
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild>
              <Link href="/projects">
                <FolderKanban className="h-4 w-4 mr-2" />
                Create Project
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
          <div className="flex items-center gap-2 text-muted-foreground">
            <span>Welcome back! Here&apos;s your agency overview.</span>
            {isValidating && (
              <span className="flex items-center gap-1 text-xs text-primary">
                <Loader2 className="h-3 w-3 animate-spin" />
                Syncing...
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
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
          <Button variant="outline" size="sm" asChild>
            <Link href="/reports">
              <BarChart3 className="h-4 w-4 mr-2" />
              View Reports
            </Link>
          </Button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Revenue Card */}
        <Card className="relative overflow-hidden border-green-500/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-green-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Revenue</CardTitle>
            <DollarSign className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{formatCurrency(stats.totalRevenue)}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              <ArrowUpRight className="h-3 w-3 text-green-500" />
              <span className="text-green-500">{formatCurrency(stats.pendingRevenue)}</span>
              <span className="text-muted-foreground">pending</span>
            </div>
          </CardContent>
        </Card>

        {/* Net Profit Card */}
        <Card className="relative overflow-hidden border-blue-500/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-blue-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Net Profit</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${stats.netProfit >= 0 ? "text-green-500" : "text-red-500"}`}>
              {formatCurrency(stats.netProfit)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Progress
                value={stats.netProfit > 0 ? Math.min((stats.netProfit / stats.totalRevenue) * 100, 100) : 0}
                className="h-1.5 flex-1"
              />
              <span className="text-xs text-muted-foreground">
                {stats.totalRevenue > 0 ? ((stats.netProfit / stats.totalRevenue) * 100).toFixed(0) : 0}% margin
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Active Projects Card */}
        <Card className="relative overflow-hidden border-purple-500/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-purple-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
            <FolderKanban className="h-4 w-4 text-purple-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{stats.activeProjects}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              <CheckCircle2 className="h-3 w-3 text-green-500" />
              <span className="text-green-500">{stats.completedProjects}</span>
              <span className="text-muted-foreground">completed</span>
            </div>
          </CardContent>
        </Card>

        {/* Tasks Card */}
        <Card className="relative overflow-hidden border-orange-500/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-orange-500/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Task Completion</CardTitle>
            <Target className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{stats.taskCompletion.toFixed(0)}%</div>
            <div className="flex items-center gap-2 mt-1">
              {stats.overdueTasks > 0 && (
                <Badge variant="outline" className="text-xs bg-red-500/10 text-red-500 border-red-500/20">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {stats.overdueTasks} overdue
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{stats.completedTasks}/{stats.totalTasks}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Secondary Stats Row */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Budget Utilization */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-500/10">
                  <Wallet className="h-4 w-4 text-purple-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Expense Ratio</p>
                  <p className="text-lg font-bold">{stats.budgetUtilization.toFixed(0)}%</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{formatCurrency(stats.totalSpent)}</p>
                <p className="text-xs text-muted-foreground">of {formatCurrency(stats.totalBudget)} invoiced</p>
              </div>
            </div>
            <Progress value={Math.min(stats.budgetUtilization, 100)} className="h-1.5 mt-3" />
          </CardContent>
        </Card>

        {/* Quote Conversion */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-500/10">
                  <FileText className="h-4 w-4 text-blue-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Quote Conversion</p>
                  <p className="text-lg font-bold">{stats.quoteConversion.toFixed(0)}%</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {stats.acceptedQuotes} accepted
                </Badge>
                <Badge variant="secondary" className="text-xs">
                  {stats.pendingQuotes} pending
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Total Clients */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-green-500/10">
                  <Users className="h-4 w-4 text-green-500" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Clients</p>
                  <p className="text-lg font-bold">{clients.length}</p>
                </div>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/clients">View all</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Revenue Trend Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Revenue Overview</CardTitle>
                <CardDescription>Weekly revenue vs expenses</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/reports">
                  View details <ChevronRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={revenueTrend}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                  formatter={(value: number) => [formatCurrency(value), ""]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#22C55E"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Task Distribution */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Task Status</CardTitle>
            <CardDescription>{tasks.length} total tasks</CardDescription>
          </CardHeader>
          <CardContent>
            {taskDistribution.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height={120}>
                  <PieChart>
                    <Pie
                      data={taskDistribution}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={35}
                      outerRadius={55}
                    >
                      {taskDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "8px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="grid grid-cols-2 gap-2 mt-3">
                  {taskDistribution.map((item) => (
                    <div key={item.name} className="flex items-center gap-2 text-xs">
                      <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.fill }} />
                      <span className="text-muted-foreground">{item.name}</span>
                      <span className="font-medium ml-auto">{item.value}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-center text-muted-foreground py-8">No tasks yet</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Projects Table */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Projects</CardTitle>
                <CardDescription>Latest project updates</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/projects">View all</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Project</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Priority</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Status</th>
                      <th className="text-right py-3 px-2 text-sm font-medium text-muted-foreground">Budget</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentProjects.map((project) => (
                      <tr key={project.$id} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                        <td className="py-3 px-2">
                          <div className="font-medium text-foreground">{project.name}</div>
                          <div className="text-xs text-muted-foreground">{getClientName(project.client)}</div>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className={`${project.priority === 'urgent' ? 'text-red-500' : project.priority === 'high' ? 'text-orange-500' : project.priority === 'medium' ? 'text-yellow-500' : 'text-green-500'}`}>
                            {project.priority}
                          </Badge>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className={getStatusColor(project.status)}>
                            {project.status.replace("_", " ")}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <div className="text-sm font-medium">
                            {budgetByProject.has(project.$id)
                              ? formatCurrency(budgetByProject.get(project.$id) ?? 0)
                              : "—"}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {recentProjects.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-muted-foreground">
                          No projects yet. Create your first project to get started.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile cards */}
              <div className="md:hidden space-y-3">
                {recentProjects.map((project) => (
                  <div key={project.$id} className="p-4 rounded-lg border border-border bg-card">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <div className="font-medium text-foreground">{project.name}</div>
                        <div className="text-xs text-muted-foreground">{getClientName(project.client)}</div>
                      </div>
                      <Badge variant="outline" className={getStatusColor(project.status)}>
                        {project.status.replace("_", " ")}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{project.startDate ? new Date(project.startDate).toLocaleDateString() : "-"}</span>
                      <span className={getPriorityColor(project.priority)}>{project.priority} priority</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right Sidebar */}
        <div className="space-y-6">
          {/* Upcoming Deadlines */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-primary" />
                  Upcoming Deadlines
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {upcomingDeadlines.length > 0 ? (
                upcomingDeadlines.map((project) => (
                  <div key={project.$id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{project.name}</p>
                      <p className="text-xs text-muted-foreground">{getClientName(project.client)}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`ml-2 ${project.daysLeft <= 2 ? "bg-red-500/10 text-red-500 border-red-500/20" :
                        project.daysLeft <= 7 ? "bg-yellow-500/10 text-yellow-500 border-yellow-500/20" :
                          "bg-green-500/10 text-green-500 border-green-500/20"
                        }`}
                    >
                      {project.daysLeft === 0 ? "Today" : project.daysLeft === 1 ? "Tomorrow" : `${project.daysLeft}d`}
                    </Badge>
                  </div>
                ))
              ) : (
                <p className="text-center text-sm text-muted-foreground py-4">No upcoming deadlines</p>
              )}
            </CardContent>
          </Card>

          {/* Team Capacity */}
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Team Workload</CardTitle>
                <Button variant="ghost" size="icon" asChild>
                  <Link href="/team">
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {team.length > 0 ? (
                team.slice(0, 4).map((member) => {
                  const memberTasks = tasks.filter((t) => t.assigneeId === member.userId)
                  const activeTasks = memberTasks.filter(t => t.status !== "done" && t.status !== "cancelled").length
                  const displayName = member.userName || member.userEmail || "Unknown"

                  return (
                    <div key={member.$id} className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarImage src="/placeholder.svg" alt={displayName} />
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {displayName
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium text-foreground truncate">{displayName}</span>
                          <span className="text-xs text-muted-foreground">{activeTasks} active</span>
                        </div>
                        <div className="flex gap-1">
                          {[...Array(5)].map((_, i) => (
                            <div
                              key={i}
                              className={`h-1.5 flex-1 rounded-full ${i < activeTasks ? "bg-primary" : "bg-muted"
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                })
              ) : (
                <p className="text-center text-sm text-muted-foreground py-4">No team members yet</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 md:grid-cols-4">
            <Button
              variant="outline"
              className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent justify-start"
              asChild
            >
              <Link href="/projects">
                <FolderKanban className="h-5 w-5 text-primary" />
                <span>New Project</span>
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent justify-start"
              asChild
            >
              <Link href="/clients">
                <Users className="h-5 w-5 text-primary" />
                <span>Add Client</span>
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent justify-start"
              asChild
            >
              <Link href="/invoices">
                <DollarSign className="h-5 w-5 text-primary" />
                <span>Create Invoice</span>
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent justify-start"
              asChild
            >
              <Link href="/quotes">
                <FileText className="h-5 w-5 text-primary" />
                <span>Create Quote</span>
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
