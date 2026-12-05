"use client"

import type React from "react"
import { useState } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useActivities, useTeamMembers, useProjects } from "@/hooks/use-data"
import {
  Search,
  Filter,
  FolderKanban,
  FileText,
  CheckCircle2,
  Receipt,
  Clock,
  Upload,
  User,
  RefreshCw,
  Calendar,
} from "lucide-react"

const actionIcons: Record<string, React.ReactNode> = {
  created: <FileText className="h-4 w-4" />,
  updated: <RefreshCw className="h-4 w-4" />,
  deleted: <Receipt className="h-4 w-4" />,
  status_changed: <CheckCircle2 className="h-4 w-4" />,
  assigned: <User className="h-4 w-4" />,
  commented: <FileText className="h-4 w-4" />,
  logged_time: <Clock className="h-4 w-4" />,
  uploaded: <Upload className="h-4 w-4" />,
}

const targetTypeColors: Record<string, string> = {
  project: "bg-primary/10 text-primary border-primary/20",
  task: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  client: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  quotation: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  invoice: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  expense: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  document: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  time_log: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  team: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  milestone: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  case_study: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  budget: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
  service: "bg-neutral-500/10 text-neutral-500 border-neutral-500/20",
}

export function ActivityPage() {
  const { activities, isLoading } = useActivities()
  const { teamMembers } = useTeamMembers()
  const { projects } = useProjects()

  const [searchQuery, setSearchQuery] = useState("")
  const [filterUser, setFilterUser] = useState<string[]>([])
  const [filterProject, setFilterProject] = useState<string[]>([])
  const [filterDate, setFilterDate] = useState<string>("")

  const projectNamesById = new Map(projects.map((project) => [project.$id, project.name]))

  const filteredActivities = activities.filter((activity) => {
    const matchesSearch =
      activity.target.toLowerCase().includes(searchQuery.toLowerCase()) ||
      activity.userName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (activity.details?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false)
    const matchesUser = filterUser.length === 0 || filterUser.includes(activity.userName)
    const matchesProject =
      filterProject.length === 0 ||
      filterProject.includes(activity.projectId || "") ||
      // Legacy activities were logged before projectId existed; match by name.
      filterProject.some((projectId) => activity.target === projectNamesById.get(projectId))
    const matchesDate = !filterDate || activity.$createdAt.startsWith(filterDate)
    return matchesSearch && matchesUser && matchesProject && matchesDate
  })

  const formatTimestamp = (timestamp: string) => {
    const date = new Date(timestamp)
    const now = new Date()
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000)

    if (diff < 60) return "Just now"
    if (diff < 3600) return `${Math.floor(diff / 60)}min ago`
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
    if (diff < 172800) return "Yesterday"
    return date.toLocaleDateString()
  }

  const groupActivitiesByDate = (activityList: typeof activities) => {
    const groups: Record<string, typeof activities> = {}

    activityList.forEach((activity) => {
      const date = new Date(activity.$createdAt)
      const today = new Date()
      const yesterday = new Date(today)
      yesterday.setDate(yesterday.getDate() - 1)

      let key: string
      if (date.toDateString() === today.toDateString()) {
        key = "Today"
      } else if (date.toDateString() === yesterday.toDateString()) {
        key = "Yesterday"
      } else {
        key = date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })
      }

      if (!groups[key]) {
        groups[key] = []
      }
      groups[key].push(activity)
    })

    return groups
  }

  const groupedActivities = groupActivitiesByDate(filteredActivities)

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Activity Log</h1>
          <p className="text-muted-foreground">Track all team activity and changes</p>
        </div>
        <Card>
          <CardContent className="p-6">
            <TableSkeleton rows={8} />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Activity Log</h1>
        <p className="text-muted-foreground">Track all team activity and changes - visible to all team members</p>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search activity..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              <Filter className="h-4 w-4" />
              User
              {filterUser.length > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {filterUser.length}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Filter by User</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {teamMembers.map((member) => (
              <DropdownMenuCheckboxItem
                key={member.$id}
                checked={filterUser.includes(member.userName || "")}
                onCheckedChange={(checked) => {
                  const name = member.userName || ""
                  setFilterUser((prev) => (checked ? [...prev, name] : prev.filter((n) => n !== name)))
                }}
              >
                {member.userName || "Unknown"}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              <FolderKanban className="h-4 w-4" />
              Project
              {filterProject.length > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {filterProject.length}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Filter by Project</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {projects.slice(0, 6).map((project) => (
              <DropdownMenuCheckboxItem
                key={project.$id}
                checked={filterProject.includes(project.$id)}
                onCheckedChange={(checked) => {
                  setFilterProject((prev) =>
                    checked ? [...prev, project.$id] : prev.filter((id) => id !== project.$id),
                  )
                }}
              >
                {project.name}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="relative">
          <Calendar className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="date"
            className="pl-9 w-auto"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
          />
        </div>

        {(filterUser.length > 0 || filterProject.length > 0 || filterDate) && (
          <Button
            variant="ghost"
            onClick={() => {
              setFilterUser([])
              setFilterProject([])
              setFilterDate("")
            }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {/* Activity Timeline */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>{filteredActivities.length} activities found</CardDescription>
        </CardHeader>
        <CardContent>
          {filteredActivities.length === 0 ? (
            <div className="text-center py-12">
              <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center mx-auto mb-4">
                <Search className="h-6 w-6 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">No activities found</p>
              {(searchQuery || filterUser.length > 0 || filterProject.length > 0 || filterDate) && (
                <Button
                  variant="link"
                  onClick={() => {
                    setSearchQuery("")
                    setFilterUser([])
                    setFilterProject([])
                    setFilterDate("")
                  }}
                >
                  Clear all filters
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {Object.entries(groupedActivities).map(([date, dayActivities]) => (
                <div key={date}>
                  <div className="flex items-center gap-2 mb-4">
                    <div className="h-px flex-1 bg-border" />
                    <span className="text-xs font-medium text-muted-foreground px-2">{date}</span>
                    <div className="h-px flex-1 bg-border" />
                  </div>

                  <div className="relative">
                    {/* Timeline line */}
                    <div className="absolute left-5 top-0 bottom-0 w-px bg-border" />

                    <div className="space-y-4">
                      {dayActivities.map((activity) => (
                        <div key={activity.$id} className="relative flex gap-4 pl-12">
                          {/* Timeline dot */}
                          <div className="absolute left-3 top-2 h-4 w-4 rounded-full border-2 border-border bg-background flex items-center justify-center">
                            <div className="h-2 w-2 rounded-full bg-primary" />
                          </div>

                          {/* Activity Card */}
                          <div className="flex-1 p-4 rounded-lg border border-border bg-card hover:bg-muted/30 transition-colors">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Avatar className="h-7 w-7">
                                  <AvatarFallback className="bg-primary/10 text-primary text-xs">
                                    {activity.userName
                                      .split(" ")
                                      .map((n) => n[0])
                                      .join("")}
                                  </AvatarFallback>
                                </Avatar>
                                <span className="font-medium text-foreground">{activity.userName}</span>
                                <span className="text-muted-foreground">{activity.action}</span>
                                <Badge variant="outline" className={targetTypeColors[activity.targetType] || ""}>
                                  {activity.target}
                                </Badge>
                              </div>
                              <span className="text-xs text-muted-foreground">
                                {formatTimestamp(activity.$createdAt)}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <span className="text-primary">{actionIcons[activity.action]}</span>
                              <span>{activity.details}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
