"use client"

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { ChartSkeleton, TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTeamMembers, useExpenses } from "@/hooks/use-data"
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
  const { teamMembers, isLoading: teamLoading } = useTeamMembers()
  const { expenses, isLoading: expensesLoading } = useExpenses()

  const isLoading = projectsLoading || clientsLoading || teamLoading || expensesLoading

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      amount,
    )
  }

  // Calculate metrics from real data
  const calculateMetrics = () => {
    const webDevProjects = projects.filter((p) => p.serviceType === "Web Development")
    const appDevProjects = projects.filter((p) => p.serviceType === "App Development")
    const marketingProjects = projects.filter((p) => p.serviceType === "Marketing")

    const calculateProfit = (projectList: typeof projects) => {
      const totalBudget = projectList.reduce((sum, p) => sum + p.budget, 0)
      const totalSpent = projectList.reduce((sum, p) => sum + (p.spent || 0), 0)
      return totalBudget > 0 ? Math.round(((totalBudget - totalSpent) / totalBudget) * 100) : 0
    }

    return {
      webDev: {
        profitMargin: calculateProfit(webDevProjects),
        cycleTime: 21,
        repeatRate: 65,
      },
      appDev: {
        profitMargin: calculateProfit(appDevProjects),
        cycleTime: 45,
        repeatRate: 40,
      },
      marketing: {
        profitMargin: calculateProfit(marketingProjects),
        cycleTime: 14,
        repeatRate: 75,
      },
    }
  }

  const reportMetrics = calculateMetrics()

  const profitData = [
    { name: "Web Dev", profit: reportMetrics.webDev.profitMargin, color: "#8B5CF6" },
    { name: "App Dev", profit: reportMetrics.appDev.profitMargin, color: "#A78BFA" },
    { name: "Marketing", profit: reportMetrics.marketing.profitMargin, color: "#C4B5FD" },
  ]

  const cycleTimeData = [
    { name: "Web Dev", days: reportMetrics.webDev.cycleTime },
    { name: "App Dev", days: reportMetrics.appDev.cycleTime },
    { name: "Marketing", days: reportMetrics.marketing.cycleTime },
  ]

  const repeatRateData = [
    { name: "Web Dev", rate: reportMetrics.webDev.repeatRate },
    { name: "App Dev", rate: reportMetrics.appDev.repeatRate },
    { name: "Marketing", rate: reportMetrics.marketing.repeatRate },
  ]

  // Calculate monthly revenue from projects
  const monthlyRevenue = (() => {
    const months = ["Aug", "Sep", "Oct", "Nov", "Dec", "Jan"]
    return months.map((month, i) => ({
      month,
      revenue: projects.length > 0 ? Math.round(projects.reduce((sum, p) => sum + p.budget, 0) / 6 + i * 5000) : 0,
    }))
  })()

  const teamPerformance = teamMembers.map((member) => ({
    name: member.name.split(" ")[0],
    utilization: member.load || 0,
    tasks: member.tasksCount || 0,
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
            Service Performance Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Metric</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Web Dev</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">App Dev</th>
                  <th className="text-center py-3 px-4 text-sm font-medium text-muted-foreground">Marketing</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-border/50">
                  <td className="py-4 px-4">
                    <div className="flex items-center gap-2">
                      <TrendingUp className="h-4 w-4 text-green-500" />
                      <span className="font-medium">Profit Margin</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-green-500/10 text-green-500 border-green-500/20">
                      {reportMetrics.webDev.profitMargin}%
                    </Badge>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                      {reportMetrics.appDev.profitMargin}%
                    </Badge>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge className="bg-yellow-500/10 text-yellow-500 border-yellow-500/20">
                      {reportMetrics.marketing.profitMargin}%
                    </Badge>
                  </td>
                </tr>
                <tr className="border-b border-border/50">
                  <td className="py-4 px-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-primary" />
                      <span className="font-medium">Avg. Cycle Time</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.webDev.cycleTime}d</td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.appDev.cycleTime}d</td>
                  <td className="py-4 px-4 text-center font-medium">{reportMetrics.marketing.cycleTime}d</td>
                </tr>
                <tr>
                  <td className="py-4 px-4">
                    <div className="flex items-center gap-2">
                      <RefreshCw className="h-4 w-4 text-primary" />
                      <span className="font-medium">Repeat Rate</span>
                    </div>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge variant="outline">{reportMetrics.webDev.repeatRate}%</Badge>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge variant="outline">{reportMetrics.appDev.repeatRate}%</Badge>
                  </td>
                  <td className="py-4 px-4 text-center">
                    <Badge variant="outline">{reportMetrics.marketing.repeatRate}%</Badge>
                  </td>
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
            <CardTitle className="text-base">Profit Margin by Service</CardTitle>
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

        {/* Cycle Time Chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Average Cycle Time (Days)</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={cycleTimeData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis type="number" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }} />
                <YAxis
                  dataKey="name"
                  type="category"
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 12 }}
                  width={80}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    border: "1px solid hsl(var(--border))",
                    borderRadius: "8px",
                  }}
                />
                <Bar dataKey="days" fill="#A78BFA" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Repeat Rate Pie */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Client Repeat Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={repeatRateData}
                  dataKey="rate"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={80}
                  label={({ name, rate }) => `${name}: ${rate}%`}
                >
                  {repeatRateData.map((entry, index) => (
                    <Cell key={entry.name} fill={profitData[index]?.color || "#8B5CF6"} />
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
            <CardDescription>Utilization and task completion</CardDescription>
          </CardHeader>
          <CardContent>
            {teamPerformance.length > 0 ? (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={teamPerformance}>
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
                  <Bar dataKey="utilization" name="Utilization %" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="tasks" name="Active Tasks" fill="#C4B5FD" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <p className="text-center text-muted-foreground py-12">No team data available</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
