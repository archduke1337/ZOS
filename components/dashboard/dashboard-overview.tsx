"use client"

import { initials } from "@/lib/ui/names"
import { formatDate } from "@/lib/dates"
import { formatCompactCurrency, formatCurrency } from "@/lib/finance/money"
import { humanizeStatus, projectStatusClasses } from "@/lib/ui/status"
import { PageHeading } from "@/components/ui/page-heading"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { KPICardSkeleton, TableSkeleton } from "./loading-skeleton"
import { FirstRunChecklist } from "./first-run-checklist"
import { useDashboardOverview, useAttentionItems } from "@/hooks/use-data"
import {
  FolderKanban,
  AlertTriangle,
  Users,
  TrendingUp,
  Calendar,
  ChevronRight,
  ArrowUpRight,
  DollarSign,
  CheckCircle2,
  FileText,
  Target,
  BarChart3,
  Wallet,
  RefreshCw,
  Loader2,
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
} from "@/components/charts/lazy-recharts"

export function DashboardOverview() {
  const { overview, isLoading: loading, isValidating, isError, refresh } = useDashboardOverview()

  const handleRefresh = () => {
    refresh()
  }

  const stats = overview?.stats
  const paymentsError = overview ? !overview.paymentsAvailable : false
  const billingTrend = overview?.billingTrend ?? []
  const upcomingDeadlines = overview?.upcomingDeadlines ?? []
  const recentProjects = overview?.recentProjects ?? []
  const projectHealth = overview?.projectHealth ?? []
  const lastUpdated = overview?.lastUpdated ? new Date(overview.lastUpdated) : null

  const taskDistribution = overview ? [
    { name: "Backlog", value: overview.taskCounts.backlog, fill: "var(--chart-1)" },
    { name: "To Do", value: overview.taskCounts.todo, fill: "var(--chart-2)" },
    { name: "In Progress", value: overview.taskCounts.in_progress, fill: "var(--chart-3)" },
    { name: "In Review", value: overview.taskCounts.in_review, fill: "var(--chart-4)" },
    { name: "Done", value: overview.taskCounts.done, fill: "var(--chart-5)" },
  ].filter(item => item.value > 0) : []

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high": return "text-muted-foreground"
      case "medium": return "text-muted-foreground"
      default: return "text-muted-foreground"
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Overview" description="Project delivery, billing, and team activity." />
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

  if (!overview || !stats) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Overview" description="Project delivery, billing, and team activity." />
        </div>
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <p className="text-muted-foreground">{isError ? "The overview could not be loaded. Please try again." : "Loading overview…"}</p>
            {isError && (
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4 mr-2" />
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (overview.counts.projects === 0 && overview.counts.clients === 0) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Overview" description="Project delivery, billing, and team activity." />
        </div>

        <FirstRunChecklist counts={{
          clients: overview.counts.clients,
          projects: overview.counts.projects,
          tasks: overview.counts.tasks,
          invoices: overview.counts.invoices,
          staff: overview.counts.staff,
          portalClients: overview.counts.portalClients,
        }} />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Overview" description="Project delivery, billing, and team activity." />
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
            Last updated: {lastUpdated ? lastUpdated.toLocaleTimeString() : "—"}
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

      <NeedsAttentionSection />

      {/* Primary KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* Revenue Card */}
        <Card className="relative overflow-hidden border-muted-foreground/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Payments received</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{paymentsError ? "Unavailable" : formatCompactCurrency(stats.totalRevenue)}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              <ArrowUpRight className="h-3 w-3 text-muted-foreground" />
              <span className="text-muted-foreground">{paymentsError ? "—" : formatCompactCurrency(stats.pendingRevenue)}</span>
              <span className="text-muted-foreground">pending</span>
            </div>
          </CardContent>
        </Card>

        {/* Payments less expenses Card */}
        <Card className="relative overflow-hidden border-muted-foreground/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Payments less expenses</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${stats.netProfit >= 0 ? "text-muted-foreground" : "text-muted-foreground"}`}>
              {paymentsError ? "Unavailable" : formatCompactCurrency(stats.netProfit)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Progress
                value={!paymentsError && stats.netProfit > 0 ? Math.min((stats.netProfit / stats.totalRevenue) * 100, 100) : 0}
                className="h-1.5 flex-1"
              />
              <span className="text-xs text-muted-foreground">
                {!paymentsError && stats.totalRevenue > 0 ? `${((stats.netProfit / stats.totalRevenue) * 100).toFixed(0)}% of payments` : "—"}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Active Projects Card */}
        <Card className="relative overflow-hidden border-muted-foreground/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
            <FolderKanban className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{stats.activeProjects}</div>
            <div className="flex items-center gap-1 text-xs mt-1">
              <CheckCircle2 className="h-3 w-3 text-muted-foreground" />
              <span className="text-muted-foreground">{stats.completedProjects}</span>
              <span className="text-muted-foreground">completed</span>
            </div>
          </CardContent>
        </Card>

        {/* Tasks Card */}
        <Card className="relative overflow-hidden border-muted-foreground/20">
          <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Task Completion</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">{stats.taskCompletion.toFixed(0)}%</div>
            <div className="flex items-center gap-2 mt-1">
              {stats.overdueTasks > 0 && (
                <Badge variant="outline" className="text-xs bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20">
                  <AlertTriangle className="h-3 w-3 mr-1" />
                  {stats.overdueTasks} overdue
                </Badge>
              )}
              <span className="text-xs text-muted-foreground">{stats.completedTasks}/{stats.totalTasks}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Project health */}
      {projectHealth.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Project health</CardTitle>
                <CardDescription>Recent projects by overdue work, budget use, and unpaid invoices</CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/projects">View all</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {projectHealth.map(project => {
              const ragMeta = {
                "at-risk": { label: "At risk", dot: "bg-destructive" },
                warning: { label: "Warning", dot: "bg-warning" },
                ok: { label: "OK", dot: "bg-success" },
              }[project.rag]
              return (
                <div key={project.$id} className="flex flex-wrap items-center gap-3 rounded-lg border border-border px-3 py-2.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${ragMeta.dot}`} aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/projects?project=${project.$id}`} className="font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">{project.name}</Link>
                    <p className="truncate text-xs text-muted-foreground">{project.clientName} · {ragMeta.label}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {project.overdueTasks > 0 && (
                      <Badge variant="outline" className="text-xs">{project.overdueTasks} overdue task{project.overdueTasks === 1 ? "" : "s"}</Badge>
                    )}
                    <Badge variant="secondary" className="text-xs">
                      {project.budgetUtilizationPct !== null ? `${project.budgetUtilizationPct.toFixed(0)}% of budget` : "No budget"}
                    </Badge>
                    {project.unpaidInvoicesCount > 0 && (
                      <Badge variant="outline" className="text-xs">{project.unpaidInvoicesCount} unpaid invoice{project.unpaidInvoicesCount === 1 ? "" : "s"}</Badge>
                    )}
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Secondary Stats Row */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Budget Utilization */}
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-muted-foreground/10">
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Expense Ratio</p>
                  <p className="text-lg font-bold">{stats.budgetUtilization.toFixed(0)}%</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground">{formatCompactCurrency(stats.totalSpent)}</p>
                <p className="text-xs text-muted-foreground">of {formatCompactCurrency(stats.totalBudget)} invoiced</p>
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
                <div className="p-2 rounded-lg bg-muted-foreground/10">
                  <FileText className="h-4 w-4 text-muted-foreground" />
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
                <div className="p-2 rounded-lg bg-muted-foreground/10">
                  <Users className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Clients</p>
                  <p className="text-lg font-bold">{overview.counts.clients}</p>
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
                <CardTitle className="text-base">Invoices issued</CardTitle>
                <CardDescription>Billed amounts by issue date over the past seven days (UTC)</CardDescription>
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
              <AreaChart data={billingTrend}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--card)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                  }}
                  formatter={(value: number | undefined) => [formatCompactCurrency(value ?? 0), ""]}
                />
                <Area
                  type="monotone"
                  dataKey="billed"
                  stroke="var(--chart-2)"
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
            <CardDescription>{overview.counts.tasks} total tasks</CardDescription>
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
                        backgroundColor: "var(--card)",
                        border: "1px solid var(--border)",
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
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[600px] overflow-x-auto">
                  <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-b border-border">
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Project</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Priority</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Status</th>
                      <th className="text-right py-3 px-2 text-sm font-medium text-muted-foreground">Budget</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentProjects.map((project) => (
                      <tr key={project.$id} className="border-b border-border/50 hover:bg-muted-bg/50 transition-colors">
                        <td className="py-3 px-2">
                          <div className="font-medium text-foreground">{project.name}</div>
                          <div className="text-xs text-muted-foreground">{project.clientName}</div>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className={`${project.priority === 'urgent' ? 'text-muted-foreground' : project.priority === 'high' ? 'text-muted-foreground' : project.priority === 'medium' ? 'text-muted-foreground' : 'text-muted-foreground'}`}>
                            {project.priority}
                          </Badge>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className={projectStatusClasses(project.status)}>
                            {humanizeStatus(project.status)}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <div className="text-sm font-medium">
                            {project.budgetTotal !== null
                              ? formatCompactCurrency(project.budgetTotal)
                              : "—"}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {recentProjects.length === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-muted-foreground">
                          No projects have been added.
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
                        <div className="text-xs text-muted-foreground">{project.clientName}</div>
                      </div>
                      <Badge variant="outline" className={projectStatusClasses(project.status)}>
                        {humanizeStatus(project.status)}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{project.startDate ? formatDate(project.startDate) : "-"}</span>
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
                  <div key={project.$id} className="flex items-center justify-between p-3 rounded-lg bg-muted-bg/50 hover:bg-muted-bg transition-colors">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{project.name}</p>
                      <p className="text-xs text-muted-foreground">{project.clientName}</p>
                    </div>
                    <Badge
                      variant="outline"
                      className={`ml-2 ${project.daysLeft <= 2 ? "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20" :
                        project.daysLeft <= 7 ? "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20" :
                          "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20"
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
                  <Link href="/team" aria-label="Open team">
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {overview.teamWorkload.length > 0 ? (
                overview.teamWorkload.map((member) => {
                  const activeTasks = member.activeTasks
                  const displayName = member.displayName

                  return (
                    <div key={member.userId} className="flex items-center gap-3">
                      <Avatar className="h-9 w-9">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {initials(displayName)}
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
                              className={`h-1.5 flex-1 rounded-full ${i < activeTasks ? "bg-primary" : "bg-muted-bg"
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

const GATEWAY_EVENT_LABELS: Record<string, string> = {
  invoice_not_found: "Payment received for a missing/deleted invoice",
  cancelled: "Payment received after the invoice was cancelled",
  draft: "Payment received while the invoice was still a draft",
  already_paid: "An extra payment arrived after the invoice was settled",
  excess_unrecorded: "Collected more than the remaining balance",
  duplicate: "Duplicate payment notification",
  unhandled_event: "Gateway event needing review",
}

/**
 * Operational exceptions that need a human: money Razorpay collected but we
 * could not book, payment links that expired unpaid, and overdue invoices.
 * Renders nothing when everything is clean.
 */
function NeedsAttentionSection() {
  const { attention, isLoading } = useAttentionItems()
  if (isLoading || !attention) return null
  const total = attention.gatewayEvents.length + attention.expiredLinks.length + attention.overdue.length
  if (total === 0) return null

  return (
    <Card className="border-warning/50 bg-warning/10 shadow-sm" role="region" aria-label="Needs attention">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-5 w-5 text-warning" aria-hidden />
          Needs attention
          <Badge variant="secondary">{total}</Badge>
        </CardTitle>
        <CardDescription className="text-muted-foreground">
          Payments and invoices that need a look — nothing here resolves itself.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {attention.gatewayEvents.length > 0 && (
          <div>
            <p className="mb-1 font-medium">Gateway payments needing reconciliation</p>
            <ul className="space-y-1">
              {attention.gatewayEvents.map(event => (
                <li key={event.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{GATEWAY_EVENT_LABELS[event.reason ?? ""] ?? event.eventType}</span>
                  {event.invoiceNumber
                    ? <Link href={event.invoiceId ? `/invoices?invoice=${event.invoiceId}` : "/invoices"} className="font-medium text-primary hover:underline">{event.invoiceNumber}</Link>
                    : <span className="text-muted-foreground">(invoice not found)</span>}
                  {event.amountCents != null && <span className="text-muted-foreground">{formatCurrency(event.amountCents / 100)}</span>}
                  <span className="text-xs text-muted-foreground">{formatDate(event.createdAt)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {attention.expiredLinks.length > 0 && (
          <div>
            <p className="mb-1 font-medium">Payment links expired before payment</p>
            <ul className="space-y-1">
              {attention.expiredLinks.map(link => (
                <li key={link.id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {link.invoiceNumber
                    ? <Link href={`/invoices?invoice=${link.invoiceId}`} className="font-medium text-primary hover:underline">{link.invoiceNumber}</Link>
                    : <span className="text-muted-foreground">Invoice</span>}
                  <span>{formatCurrency(link.amount)} link expired {formatDate(link.expiredAt ?? "")} — re-issue from the invoice if still due.</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {attention.overdue.length > 0 && (
          <div>
            <p className="mb-1 font-medium">Overdue invoices</p>
            <ul className="space-y-1">
              {attention.overdue.map(row => (
                <li key={row.invoiceId} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link href={`/invoices?invoice=${row.invoiceId}`} className="font-medium text-primary hover:underline">{row.invoiceNumber}</Link>
                  <span>{formatCurrency(row.balance)} due since {formatDate(row.dueDate)}</span>
                  <Badge variant="destructive">Overdue</Badge>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
