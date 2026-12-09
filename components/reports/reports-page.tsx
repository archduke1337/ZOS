"use client"

import { formatCurrency, formatCompactCurrency } from "@/lib/finance/money"
import { humanizeStatus } from "@/lib/ui/status"
import { PageHeading } from "@/components/ui/page-heading"

import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ChartSkeleton } from "@/components/dashboard/loading-skeleton"
import { useReportsOverview } from "@/hooks/use-data"
import type { ReportsRange } from "@/lib/reports/overview"
import {
  Download, TrendingUp, Users, DollarSign,
  BarChart3, FileText, CheckCircle2, Calendar, Target, Wallet,
  PieChartIcon, RefreshCw, Loader2, Clock, Receipt,
} from "lucide-react"
import {
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Line, PieChart, Pie, Cell,
  AreaChart, Area, Legend,
} from "@/components/charts/lazy-recharts"

const expenseCategoryColors = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-2)", "var(--chart-4)"]

export function ReportsPage() {
  const [dateRange, setDateRange] = useState<ReportsRange>("30d")
  const { overview, isLoading, isValidating, isError, refresh } = useReportsOverview(dateRange)

  const paymentsError = overview ? !overview.paymentsAvailable : false
  const overviewMetrics = overview?.overviewMetrics
  const expensesByCategory = overview?.expensesByCategory ?? []
  const clientRevenue = overview?.clientRevenue ?? []
  const monthlyTrend = overview?.monthlyTrend ?? []
  const invoiceStatus = overview?.invoiceStatus ?? []
  const taskMetrics = overview?.taskMetrics
  const teamWorkload = overview?.teamWorkload ?? []
  const receivablesAging = overview?.receivablesAging ?? []
  const clientProfit = overview?.clientProfit ?? []
  const lastUpdated = overview?.lastUpdated ? new Date(overview.lastUpdated) : null

  const handleRefresh = () => { refresh() }

  // ── Export ────────────────────────────────────────────────────────────

  const exportReport = () => {
    if (!overview) return
    const reportData = {
      generatedAt: new Date().toISOString(),
      dateRange,
      overview: overview.overviewMetrics,
      expenses: overview.expensesByCategory,
      tasks: overview.taskMetrics,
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

  if (!overview || !overviewMetrics || !taskMetrics) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Reports" description="Billing, expenses, and project activity." />
        </div>
        <Card>
          <CardContent className="py-12 text-center space-y-4">
            <p className="text-muted-foreground">{isError ? "Reports could not be loaded. Please try again." : "Loading reports…"}</p>
            {isError && (
              <Button variant="outline" size="sm" onClick={handleRefresh}>
                <RefreshCw className="h-4 w-4 mr-2" aria-hidden="true" />
                Retry
              </Button>
            )}
          </CardContent>
        </Card>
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
          <Select value={dateRange} onValueChange={(v) => setDateRange(v as ReportsRange)}>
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
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-muted-foreground" /> Payments received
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
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-muted-foreground" /> Payments less expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${overviewMetrics.netProfit >= 0 ? "text-muted-foreground" : "text-muted-foreground"}`}>
              {paymentsError ? "Unavailable" : formatCurrency(overviewMetrics.netProfit)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <Progress value={Math.abs(overviewMetrics.profitMargin)} className="h-1.5 flex-1" />
              <span className="text-xs text-muted-foreground">{paymentsError ? "—" : `${overviewMetrics.profitMargin.toFixed(1)}% of payments`}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Wallet className="h-4 w-4 text-muted-foreground" /> Total Expenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overviewMetrics.totalExpenses)}</div>
            <p className="text-xs text-muted-foreground mt-1">{overview.expenseTransactions} transactions</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Target className="h-4 w-4 text-muted-foreground" /> Quote Conversion
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-muted-foreground">{overviewMetrics.conversionRate.toFixed(0)}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              {formatCompactCurrency(overviewMetrics.acceptedQuotesValue)} of {formatCompactCurrency(overviewMetrics.quotesValue)}
            </p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-muted-foreground" /> Billable hours
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{overviewMetrics.billableHours ?? 0}h</div>
            <p className="text-xs text-muted-foreground mt-1">Billable time logged in period</p>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-gradient-to-br from-muted-foreground/20 to-transparent rounded-bl-full" />
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <Receipt className="h-4 w-4 text-muted-foreground" /> Expense GST
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{formatCurrency(overviewMetrics.expenseGstTotal ?? 0)}</div>
            <p className="text-xs text-muted-foreground mt-1">GST on expenses (input credit)</p>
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
                  <stop offset="5%" stopColor="var(--chart-2)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorExpenses" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--chart-3)" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="var(--chart-3)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} />
              <YAxis tick={{ fill: "var(--muted-foreground)", fontSize: 12 }} tickFormatter={(v) => formatCompactCurrency(v)} />
              <Tooltip
                contentStyle={{ backgroundColor: "var(--card)", border: "1px solid var(--border)", borderRadius: "8px" }}
                formatter={(value: number | undefined, name: string | undefined) => [formatCurrency(value ?? 0), name ?? ""]}
              />
              <Legend />
              <Area type="monotone" dataKey="revenue" name="Payments received" stroke="var(--chart-2)" fillOpacity={1} fill="url(#colorRevenue)" strokeWidth={2} />
              <Area type="monotone" dataKey="expenses" name="Expenses" stroke="var(--chart-3)" fillOpacity={1} fill="url(#colorExpenses)" strokeWidth={2} />
              <Line type="monotone" dataKey="profit" name="Payments less expenses" stroke="var(--chart-1)" strokeWidth={2} dot={{ fill: "var(--chart-1)" }} />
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
                      formatter={(value: number | undefined) => formatCurrency(value ?? 0)}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 mt-4">
                  {expensesByCategory.slice(0, 4).map((cat, i) => (
                    <div key={cat.name} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-full" style={{ backgroundColor: expenseCategoryColors[i] }} />
                        <span className="text-muted-foreground capitalize">{humanizeStatus(cat.name)}</span>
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
              {invoiceStatus.map(({ status, count, total }) => {
                const colors: Record<string, string> = {
                  paid: "bg-muted-foreground", sent: "bg-muted-foreground", partially_paid: "bg-muted-foreground",
                  overdue: "bg-muted-foreground", draft: "bg-muted-foreground/50", cancelled: "bg-muted-foreground/30",
                }
                return (
                  <div key={status} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div className={`w-2.5 h-2.5 rounded-full ${colors[status]}`} />
                      <span className="capitalize">{humanizeStatus(status)}</span>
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

      {/* Receivables aging & client profit */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5 text-primary" /> Receivables aging
            </CardTitle>
            <CardDescription>Open invoice balances by days overdue, after payments and credit notes, as of today</CardDescription>
          </CardHeader>
          <CardContent>
            {paymentsError ? (
              <p className="py-12 text-center text-muted-foreground">Payments unavailable</p>
            ) : receivablesAging.some(bucket => bucket.count > 0) ? (
              <div className="space-y-3">
                {receivablesAging.map(bucket => (
                  <div key={bucket.key} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span>{bucket.label}</span>
                      <Badge variant="secondary" className="text-xs">{bucket.count}</Badge>
                    </div>
                    <span className="font-medium">{formatCurrency(bucket.amount)}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
                  <span className="font-medium">Total outstanding</span>
                  <span className="font-bold">{formatCurrency(receivablesAging.reduce((sum, bucket) => sum + bucket.amount, 0))}</span>
                </div>
              </div>
            ) : (
              <p className="py-12 text-center text-muted-foreground">No outstanding receivables</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-primary" /> Client profit
            </CardTitle>
            <CardDescription>Cash payments in the selected period less expenses allocated via projects</CardDescription>
          </CardHeader>
          <CardContent>
            {!paymentsError && clientProfit.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] overflow-x-auto">
                  <thead className="sticky top-0 z-10 bg-card">
                    <tr className="border-b border-border">
                      <th className="py-2 pr-2 text-left text-sm font-medium text-muted-foreground">Client</th>
                      <th className="py-2 px-2 text-right text-sm font-medium text-muted-foreground">Payments</th>
                      <th className="py-2 px-2 text-right text-sm font-medium text-muted-foreground">Expenses</th>
                      <th className="py-2 pl-2 text-right text-sm font-medium text-muted-foreground">Profit</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clientProfit.map(row => (
                      <tr key={row.clientId ?? "unassigned"} className="border-b border-border/50">
                        <td className="py-2 pr-2 text-sm font-medium">{row.name}</td>
                        <td className="py-2 px-2 text-right text-sm">{formatCurrency(row.revenue)}</td>
                        <td className="py-2 px-2 text-right text-sm">{formatCurrency(row.expenses)}</td>
                        <td className={`py-2 pl-2 text-right text-sm font-bold ${row.profit < 0 ? "text-destructive" : ""}`}>{formatCurrency(row.profit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="py-12 text-center text-muted-foreground">{paymentsError ? "Payments unavailable" : "No client profit data for this period"}</p>
            )}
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
              <div className="space-y-2 p-4 rounded-lg bg-muted-foreground/10">
                <p className="text-sm text-muted-foreground">Completed</p>
                <p className="text-2xl font-bold text-muted-foreground">{taskMetrics.completed}</p>
                <Progress value={taskMetrics.completionRate} className="h-1.5 [&>div]:bg-muted-foreground" />
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-muted-foreground/10">
                <p className="text-sm text-muted-foreground">In Progress</p>
                <p className="text-2xl font-bold text-muted-foreground">{taskMetrics.inProgress}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-muted-foreground/10">
                <p className="text-sm text-muted-foreground">To Do</p>
                <p className="text-2xl font-bold text-muted-foreground">{taskMetrics.todo}</p>
              </div>
              <div className="space-y-2 p-4 rounded-lg bg-muted-foreground/10">
                <p className="text-sm text-muted-foreground">Overdue</p>
                <p className="text-2xl font-bold text-muted-foreground">{taskMetrics.overdue}</p>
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
                        <p className="text-xs text-muted-foreground">{member.completed} completed</p>
                      </div>
                    </div>
                    <div className="flex gap-1 h-2">
                      {member.total > 0 && (
                        <>
                          <div className="bg-muted-foreground rounded-l" style={{ width: `${(member.completed / member.total) * 100}%` }} />
                          <div className="bg-muted-foreground rounded-r" style={{ width: `${(member.inProgress / member.total) * 100}%` }} />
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
              <p className="text-3xl font-bold text-primary">{overview.projectsTotal}</p>
              <p className="text-sm text-muted-foreground">Total Projects</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-muted-foreground/10">
              <p className="text-3xl font-bold text-muted-foreground">{overviewMetrics.activeProjects}</p>
              <p className="text-sm text-muted-foreground">Active</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-muted-foreground/10">
              <p className="text-3xl font-bold text-muted-foreground">{overviewMetrics.completedProjects}</p>
              <p className="text-sm text-muted-foreground">Completed</p>
            </div>
            <div className="text-center p-4 rounded-lg bg-muted-foreground/10">
              <p className="text-3xl font-bold text-muted-foreground">{overview.clientsTotal}</p>
              <p className="text-sm text-muted-foreground">Total Clients</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
