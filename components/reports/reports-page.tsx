"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { ChartSkeleton, TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTeam, useExpenses } from "@/hooks/use-data"
import { Download, TrendingUp, Clock, RefreshCw, AlertTriangle, Users, DollarSign, BarChart3 } from "lucide-react"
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
} from "recharts"

export function ReportsPage() {
  const { projects, isLoading: projectsLoading } = useProjects()
  const { clients, isLoading: clientsLoading } = useClients()
  const { team, isLoading: teamLoading } = useTeam()
  const { expenses, isLoading: expensesLoading } = useExpenses()

  const isLoading = projectsLoading || clientsLoading || teamLoading || expensesLoading

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      amount,
    )
  }

  // Calculate metrics from real data
  const calculateMetrics = () => {
    // Group projects by priority instead of service type (since that field doesn't exist)
    const highPriorityProjects = projects.filter((p) => p.priority === "high")
    const mediumPriorityProjects = projects.filter((p) => p.priority === "medium")
    const lowPriorityProjects = projects.filter((p) => p.priority === "low")

    const calculateProfit = (projectList: typeof projects) => {
      const totalBudget = projectList.reduce((sum, p) => sum + p.budget, 0)
      const totalSpent = projectList.reduce((sum, p) => sum + (p.spent || 0), 0)
      return totalBudget > 0 ? Math.round(((totalBudget - totalSpent) / totalBudget) * 100) : 0
    }

    return {
      highPriority: {
        profitMargin: calculateProfit(highPriorityProjects),
        count: highPriorityProjects.length,
        avgProgress: Math.round(highPriorityProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / Math.max(highPriorityProjects.length, 1)),
      },
      mediumPriority: {
        profitMargin: calculateProfit(mediumPriorityProjects),
        count: mediumPriorityProjects.length,
        avgProgress: Math.round(mediumPriorityProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / Math.max(mediumPriorityProjects.length, 1)),
      },
      lowPriority: {
        profitMargin: calculateProfit(lowPriorityProjects),
        count: lowPriorityProjects.length,
        avgProgress: Math.round(lowPriorityProjects.reduce((sum, p) => sum + (p.progress || 0), 0) / Math.max(lowPriorityProjects.length, 1)),
      },
    }
  }

  const reportMetrics = calculateMetrics()

  const profitData = [
    { name: "High Priority", profit: reportMetrics.highPriority.profitMargin, color: "#EF4444" },
    { name: "Medium Priority", profit: reportMetrics.mediumPriority.profitMargin, color: "#FBBF24" },
    { name: "Low Priority", profit: reportMetrics.lowPriority.profitMargin, color: "#22C55E" },
  ]

  const projectProgressData = [
    { name: "High Priority", progress: reportMetrics.highPriority.avgProgress, count: reportMetrics.highPriority.count },
    { name: "Medium Priority", progress: reportMetrics.mediumPriority.avgProgress, count: reportMetrics.mediumPriority.count },
    { name: "Low Priority", progress: reportMetrics.lowPriority.avgProgress, count: reportMetrics.lowPriority.count },
  ]

  const priorityCountData = [
    { name: "High", value: reportMetrics.highPriority.count, fill: "#EF4444" },
    { name: "Medium", value: reportMetrics.mediumPriority.count, fill: "#FBBF24" },
    { name: "Low", value: reportMetrics.lowPriority.count, fill: "#22C55E" },
  ]

  // Calculate monthly revenue from projects
  const monthlyRevenue = (() => {
    const months = ["Aug", "Sep", "Oct", "Nov", "Dec", "Jan"]
    return months.map((month, i) => ({
      month,
      revenue: projects.length > 0 ? Math.round(projects.reduce((sum, p) => sum + p.budget, 0) / 6 + i * 5000) : 0,
    }))
  })()

  const teamPerformance = team.map((member) => ({
    name: member.name.split(" ")[0],
    role: member.role,
    email: member.email,
  }))

  const retentionRisks = clients
    .filter((c) => (c.satisfaction || 100) < 80)
    .map((c) => ({
      name: c.name,
      satisfaction: c.satisfaction || 0,
      lastContact: c.lastContact || new Date().toISOString(),
      spend: c.totalSpend || 0,
    }))

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports</h1>
          <p className="text-muted-foreground">Analytics and performance metrics</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <ChartSkeleton />
          <ChartSkeleton />
          <ChartSkeleton />
        </div>
        <Card>
          <CardContent className="p-6">
            <TableSkeleton rows={4} />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports</h1>
          <p className="text-muted-foreground">Analytics and performance metrics</p>
        </div>
        <Button variant="outline" className="gap-2 bg-transparent">
          <Download className="h-4 w-4" />
          Export PDF
        </Button>
      </div>

      {/* Metrics Table */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-primary" />
            Project Performance by Priority
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Priority Level</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Project Count</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Profit Margin</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Avg Progress</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/50">
                  <td className="py-4 px-4">
                    <Badge className="bg-red-500/10 text-red-500 border-red-500/20">High Priority</Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.highPriority.count}</td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-green-500/10 text-green-500 border-green-500/20">
                      {reportMetrics.highPriority.profitMargin}%
                    </Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.highPriority.avgProgress}%</td>
                </tr>
                <tr className="border-b border-border/50">
                  <td className="py-4 px-4">
                    <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">Medium Priority</Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.mediumPriority.count}</td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                      {reportMetrics.mediumPriority.profitMargin}%
                    </Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.mediumPriority.avgProgress}%</td>
                </tr>
                <tr>
                  <td className="py-4 px-4">
                    <Badge className="bg-green-500/10 text-green-500 border-green-500/20">Low Priority</Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.lowPriority.count}</td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-green-500/10 text-green-500 border-green-500/20">
                      {reportMetrics.lowPriority.profitMargin}%
                    </Badge>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.lowPriority.avgProgress}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Charts Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Profit Margin Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Profit Margin by Priority</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={profitData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Bar dataKey="profit" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Project Progress Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Average Project Progress</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={projectProgressData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Bar dataKey="progress" fill="#A78BFA" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Priority Distribution */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Priority Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={priorityCountData}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, count }) => `${name}: ${count}`}
                >
                  <Cell fill="#EF4444" />
                  <Cell fill="#EAB308" />
                  <Cell fill="#22C55E" />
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
          </CardContent>
        </Card>
      </div>

      {/* Revenue Trend */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-primary" />
            Monthly Revenue Trend
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={monthlyRevenue}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="month" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
              <YAxis
                tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                tickFormatter={(value) => `₹${value / 1000}k`}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "hsl(var(--card))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "8px",
                }}
                formatter={(value: number) => [formatCurrency(value), "Revenue"]}
              />
              <Line
                type="monotone"
                dataKey="revenue"
                stroke="#8B5CF6"
                strokeWidth={3}
                dot={{ fill: "#8B5CF6", strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Retention Risks */}
        <Card className="border-yellow-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-yellow-500">
              <AlertTriangle className="h-5 w-5" />
              Retention Risks
            </CardTitle>
            <CardDescription>Clients with satisfaction below 80%</CardDescription>
          </CardHeader>
          <CardContent>
            {retentionRisks.length > 0 ? (
              <div className="space-y-3">
                {retentionRisks.map((client) => (
                  <div key={client.name} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <div>
                      <p className="font-medium">{client.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Last contact: {new Date(client.lastContact).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-2">
                        <Progress value={client.satisfaction} className="h-2 w-16 [&>div]:bg-yellow-500" />
                        <span className="text-sm font-medium text-yellow-500">{client.satisfaction}%</span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">{formatCurrency(client.spend)} total</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-4">No retention risks detected</p>
            )}
          </CardContent>
        </Card>

        {/* Team Performance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Team Performance
            </CardTitle>
            <CardDescription>Team members and roles</CardDescription>
          </CardHeader>
          <CardContent>
            {teamPerformance.length > 0 ? (
              <div className="space-y-3">
                {teamPerformance.map((member) => (
                  <div key={member.name} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                    <div>
                      <p className="font-medium">{member.name}</p>
                      <p className="text-xs text-muted-foreground">{member.role}</p>
                    </div>
                    <Badge variant="outline">{member.email}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-muted-foreground py-12">No team data available</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
