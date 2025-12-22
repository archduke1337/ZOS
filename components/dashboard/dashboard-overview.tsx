"use client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { KPICardSkeleton, TableSkeleton } from "./loading-skeleton"
import { useProjects, useTasks, useTeam, useClients, useExpenses } from "@/hooks/use-data"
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
} from "lucide-react"
import Link from "next/link"
import { useMemo } from "react"

export function DashboardOverview() {
  const { projects, isLoading: projectsLoading } = useProjects()
  const { tasks, isLoading: tasksLoading } = useTasks()
  const { team, isLoading: teamLoading } = useTeam()
  const { clients, isLoading: clientsLoading } = useClients()
  const { expenses, isLoading: expensesLoading } = useExpenses()

  const loading = projectsLoading || tasksLoading || teamLoading || clientsLoading || expensesLoading

  const stats = useMemo(() => {
    const activeProjects = projects.filter((p) => p.status === "in-progress").length
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "done",
    ).length
    const totalRevenue = clients.reduce((acc, c) => acc + (c.totalSpend || 0), 0)
    const totalExpenses = expenses.reduce((acc, e) => acc + e.amount, 0)
    const profit = totalRevenue - totalExpenses

    return { activeProjects, overdueTasks, totalRevenue, totalExpenses, profit }
  }, [projects, tasks, clients, expenses])

  const upcomingDeadlines = useMemo(() => {
    const today = new Date()
    const next7Days = Array.from({ length: 7 }, (_, i) => {
      const date = new Date(today)
      date.setDate(date.getDate() + i)
      return date
    })

    return next7Days.map((date, index) => {
      const dateStr = date.toISOString().split("T")[0]
      const projectCount = projects.filter((p) => p.deadline && p.deadline.startsWith(dateStr)).length

      return {
        date: date.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
        day: date.toLocaleDateString("en-US", { weekday: "short" }),
        projects: projectCount,
        isToday: index === 0,
      }
    })
  }, [projects])

  const kpiData = useMemo(
    () => [
      {
        title: "Active Projects",
        value: stats.activeProjects,
        change: "+2",
        trend: "up" as const,
        icon: FolderKanban,
      },
      {
        title: "Overdue Tasks",
        value: stats.overdueTasks,
        change: stats.overdueTasks > 0 ? `${stats.overdueTasks}` : "0",
        trend: stats.overdueTasks > 0 ? ("up" as const) : ("down" as const),
        icon: AlertTriangle,
      },
      {
        title: "Total Clients",
        value: clients.length,
        change: "+3",
        trend: "up" as const,
        icon: Users,
      },
      {
        title: "Net Profit",
        value: `₹${(stats.profit / 1000).toFixed(1)}k`,
        change: "+12%",
        trend: "up" as const,
        icon: DollarSign,
      },
    ],
    [stats, clients.length],
  )

  const recentProjects = useMemo(() => projects.slice(0, 5), [projects])

  const getStatusColor = (status: string) => {
    switch (status) {
      case "done":
        return "bg-green-500/10 text-green-500 border-green-500/20"
      case "in-progress":
        return "bg-primary/10 text-primary border-primary/20"
      case "review":
        return "bg-yellow-500/10 text-yellow-500 border-yellow-500/20"
      default:
        return "bg-muted text-muted-foreground border-border"
    }
  }

  const getClientName = (clientId: string) => {
    const client = clients.find((c) => c.$id === clientId)
    return client?.name || "Unknown Client"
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
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <FolderKanban className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No data yet</h3>
          <p className="text-muted-foreground mb-4">Get started by adding your first client or project.</p>
          <div className="flex gap-3 justify-center">
            <Button asChild>
              <Link href="/clients">Add Client</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/projects">Create Project</Link>
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Dashboard</h1>
        <p className="text-muted-foreground">Welcome back! Here&apos;s your agency overview.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {kpiData.map((kpi) => (
          <Card key={kpi.title} className="relative overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{kpi.title}</CardTitle>
              <kpi.icon className="h-4 w-4 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-foreground">{kpi.value}</div>
              <div className="flex items-center gap-1 text-xs">
                {kpi.trend === "up" ? (
                  <ArrowUpRight className="h-3 w-3 text-green-500" />
                ) : (
                  <ArrowDownRight className="h-3 w-3 text-green-500" />
                )}
                <span className="text-green-500">{kpi.change}</span>
                <span className="text-muted-foreground">vs last month</span>
              </div>
            </CardContent>
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-primary/20">
              <div className="h-full w-2/3 bg-primary" />
            </div>
          </Card>
        ))}
      </div>

      {/* Calendar Strip */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" />
              Upcoming Deadlines
            </CardTitle>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/projects">
                View all <ChevronRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 overflow-x-auto pb-2">
            {upcomingDeadlines.map((day) => (
              <div
                key={day.date}
                className={`flex flex-col items-center min-w-[70px] p-3 rounded-lg border transition-colors ${
                  day.isToday ? "bg-primary/10 border-primary" : "bg-secondary/50 border-border hover:border-primary/50"
                }`}
              >
                <span className="text-xs text-muted-foreground">{day.day}</span>
                <span className={`text-sm font-semibold ${day.isToday ? "text-primary" : "text-foreground"}`}>
                  {day.date.split(" ")[1]}
                </span>
                {day.projects > 0 && (
                  <Badge
                    variant="secondary"
                    className={`mt-1 text-[10px] px-1.5 ${day.isToday ? "bg-primary text-primary-foreground" : ""}`}
                  >
                    {day.projects}
                  </Badge>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Projects Table */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Recent Projects</CardTitle>
                <CardDescription>Latest project updates across the team</CardDescription>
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
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Client</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Progress</th>
                      <th className="text-left py-3 px-2 text-sm font-medium text-muted-foreground">Status</th>
                      <th className="text-right py-3 px-2 text-sm font-medium text-muted-foreground">Updated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentProjects.map((project) => (
                      <tr key={project.$id} className="border-b border-border/50 hover:bg-muted/50 transition-colors">
                        <td className="py-3 px-2">
                          <div className="font-medium text-foreground">{project.name}</div>
                          <div className="text-xs text-muted-foreground">{project.services?.join(", ")}</div>
                        </td>
                        <td className="py-3 px-2 text-sm text-muted-foreground">{getClientName(project.clientId)}</td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2">
                            <Progress value={project.progress || 0} className="h-2 w-20" />
                            <span className="text-xs text-muted-foreground">{project.progress || 0}%</span>
                          </div>
                        </td>
                        <td className="py-3 px-2">
                          <Badge variant="outline" className={getStatusColor(project.status)}>
                            {project.status.replace("-", " ")}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <div className="text-xs text-muted-foreground">
                            {new Date(project.$updatedAt).toLocaleDateString()}
                          </div>
                          <div className="text-xs text-primary">{project.lastUpdatedBy || "System"}</div>
                        </td>
                      </tr>
                    ))}
                    {recentProjects.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-muted-foreground">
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
                        <div className="text-xs text-muted-foreground">{getClientName(project.clientId)}</div>
                      </div>
                      <Badge variant="outline" className={getStatusColor(project.status)}>
                        {project.status.replace("-", " ")}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2 mb-2">
                      <Progress value={project.progress || 0} className="h-2 flex-1" />
                      <span className="text-xs text-muted-foreground">{project.progress || 0}%</span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>{project.services?.join(", ")}</span>
                      <span className="text-primary">{project.lastUpdatedBy || "System"}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Team Capacity */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Team Capacity</CardTitle>
                <CardDescription>Current workload distribution</CardDescription>
              </div>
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
                const memberTasks = tasks.filter((t) => t.assigneeId === member.$id)
                const load = Math.min(100, memberTasks.length * 15 + 20)

                return (
                  <div key={member.$id} className="flex items-center gap-3">
                    <Avatar className="h-9 w-9">
                      <AvatarImage src="/placeholder.svg" alt={member.name} />
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        {member.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-foreground truncate">{member.name}</span>
                        <span
                          className={`text-xs font-medium ${load > 85 ? "text-destructive" : load > 70 ? "text-yellow-500" : "text-green-500"}`}
                        >
                          {load}%
                        </span>
                      </div>
                      <Progress
                        value={load}
                        className={`h-1.5 ${load > 85 ? "[&>div]:bg-destructive" : load > 70 ? "[&>div]:bg-yellow-500" : "[&>div]:bg-green-500"}`}
                      />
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

      {/* Quick Actions */}
      <div className="grid gap-4 md:grid-cols-4">
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent"
          asChild
        >
          <Link href="/projects">
            <FolderKanban className="h-5 w-5 text-primary" />
            <span>New Project</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent"
          asChild
        >
          <Link href="/clients">
            <Users className="h-5 w-5 text-primary" />
            <span>Add Client</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent"
          asChild
        >
          <Link href="/quotes">
            <Clock className="h-5 w-5 text-primary" />
            <span>Create Quote</span>
          </Link>
        </Button>
        <Button
          variant="outline"
          className="h-auto py-4 flex flex-col gap-2 border-primary/20 hover:bg-primary/5 bg-transparent"
          asChild
        >
          <Link href="/reports">
            <TrendingUp className="h-5 w-5 text-primary" />
            <span>View Reports</span>
          </Link>
        </Button>
      </div>
    </div>
  )
}
