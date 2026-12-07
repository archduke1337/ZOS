"use client"

import { BoardChangeDialog } from "@/components/delivery/board-change-dialog"
import { PageHeading } from "@/components/ui/page-heading"

import React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTeam, useTasks, useProjects, useTimeLogsForRange } from "@/hooks/use-data"
import { updateTeamMember, updateTask } from "@/lib/appwrite/data-actions"
import type { TeamMember, Task } from "@/lib/appwrite/types"
import { Mail, AlertTriangle, ChevronLeft, ChevronRight, Users, Edit2, Save, X, Loader2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { localDateKey, localDayBoundary } from "@/lib/dates"

const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
const WEEKLY_HOURS_TARGET = 40
const DAILY_HOURS_TARGET = 8

const generateWeekCalendar = (weekOffset = 0) => {
  const today = new Date()
  const startOfWeek = new Date(today)
  // Monday-first week; offset moves the whole window forward/back by weeks.
  const daysSinceMonday = (today.getDay() + 6) % 7
  startOfWeek.setDate(today.getDate() - daysSinceMonday + weekOffset * 7)

  return weekDays.map((day, index) => {
    const date = new Date(startOfWeek)
    date.setDate(startOfWeek.getDate() + index)
    return {
      day,
      date: date.getDate(),
      isToday: date.toDateString() === today.toDateString(),
      // Local calendar date; toISOString() can shift the day in non-UTC zones.
      fullDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`,
    }
  })
}

export function TeamPage() {
  const { team, isLoading, mutate } = useTeam()
  const { tasks, mutate: mutateTasks } = useTasks()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [weekOffset, setWeekOffset] = useState(0)
  const [editingMember, setEditingMember] = useState<string | null>(null)
  const [editRole, setEditRole] = useState<string>("member")
  const [isPending, startTransition] = useTransition()
  const [reassigningTask, setReassigningTask] = useState<Task | null>(null)
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)

  const weekCalendar = generateWeekCalendar(weekOffset)
  const { timeLogs: weekTimeLogs } = useTimeLogsForRange(
    localDayBoundary(weekCalendar[0].fullDate, false),
    localDayBoundary(weekCalendar[6].fullDate, true),
  )

  const getMemberTasks = (userId: string) => {
    return tasks.filter((t) => t.assigneeId === userId)
  }

  const hoursByMemberDay = new Map<string, number>()
  const hoursByMember = new Map<string, number>()
  for (const log of weekTimeLogs) {
    const day = localDateKey(log.logDate || "")
    if (!day) continue
    const dayKey = `${log.userId}|${day}`
    hoursByMemberDay.set(dayKey, (hoursByMemberDay.get(dayKey) ?? 0) + (log.hours || 0))
    hoursByMember.set(log.userId, (hoursByMember.get(log.userId) ?? 0) + (log.hours || 0))
  }
  const getMemberDayHours = (userId: string, day: string) => hoursByMemberDay.get(`${userId}|${day}`) ?? 0
  const getMemberWeekHours = (userId: string) => hoursByMember.get(userId) ?? 0

  const getLoadColor = (load: number) => {
    if (load > 85) return "text-destructive"
    if (load > 70) return "text-neutral-500"
    return "text-neutral-500"
  }

  const getLoadBg = (load: number) => {
    if (load > 85) return "[&>div]:bg-destructive"
    if (load > 70) return "[&>div]:bg-neutral-500"
    return "[&>div]:bg-neutral-500"
  }

  const handleDragStart = (e: React.DragEvent, task: Task) => {
    setDraggedTask(task)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", task.$id)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  async function reassignTask(task: Task, userId: string) {
    await updateTask(task.$id, { assigneeId: userId || null })
    void mutateTasks().catch(() => undefined)
    toast({ title: userId ? "Task reassigned" : "Task unassigned" })
  }

  const handleDrop = (event: React.DragEvent, userId: string) => {
    event.preventDefault()
    const task = draggedTask
    setDraggedTask(null)
    if (!task || isPending || task.assigneeId === userId) return
    startTransition(async () => {
      try {
        await reassignTask(task, userId)
      } catch {
        toast({ title: "Could not reassign task", variant: "destructive" })
      }
    })
  }

  const handleEditStart = (member: TeamMember) => {
    setEditingMember(member.$id)
    setEditRole(member.role)
  }

  const handleSaveEdit = (memberId: string) => {
    startTransition(async () => {
      try {
        await updateTeamMember(memberId, { role: editRole })
        toast({ title: "Team member updated" })
        setEditingMember(null)
        mutate()
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update team member",
          variant: "destructive",
        })
      }
    })
  }

  const handleCancelEdit = () => {
    setEditingMember(null)
  }

  const getProjectName = (projectId: string) => {
    return projects.find((p) => p.$id === projectId)?.name || "Unknown"
  }

  const getMemberDisplayName = (member: TeamMember) => member.userName || member.userEmail || "Unknown"

  const getMemberInitials = (member: TeamMember) => {
    const name = getMemberDisplayName(member)
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
  }

  const roleLabel = (role: string) => {
    return role === "lead" ? "Lead" : role === "observer" ? "Viewer" : "Member"
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Team" description="Project assignments and weekly capacity." />
        </div>
        <Card>
          <CardContent className="p-6">
            <TableSkeleton rows={5} />
          </CardContent>
        </Card>
      </div>
    )
  }

  if (team.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Team" description="Project assignments and weekly capacity." />
        </div>
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Users className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No team members yet</h3>
          <p className="text-muted-foreground mb-4">
            Team members are created when users sign up. Invite your team to get started.
          </p>
        </Card>
      </div>
    )
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        <div>
          <PageHeading title="Team" description="Project assignments and weekly capacity." />
        </div>

        {/* Weekly Calendar Header */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Weekly Capacity Overview</CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" aria-label="Previous week" className="h-8 w-8" onClick={() => setWeekOffset(weekOffset - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-muted-foreground min-w-[100px] text-center">
                  {weekOffset === 0 ? "This Week" : weekOffset > 0 ? `+${weekOffset} week` : `${weekOffset} week`}
                </span>
                <Button variant="ghost" size="icon" aria-label="Next week" className="h-8 w-8" onClick={() => setWeekOffset(weekOffset + 1)}>
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <div className="grid grid-cols-8 gap-2 min-w-[700px]">
                <div className="font-medium text-sm text-muted-foreground p-2">Team Member</div>
                {weekCalendar.map((day) => (
                  <div key={day.day} className={`text-center p-2 rounded-lg ${day.isToday ? "bg-primary/10" : ""}`}>
                    <div className="text-xs text-muted-foreground">{day.day}</div>
                    <div className={`text-sm font-semibold ${day.isToday ? "text-primary" : "text-foreground"}`}>
                      {day.date}
                    </div>
                  </div>
                ))}

                {team.map((member) => (
                  <React.Fragment key={member.$id}>
                    <div className="flex items-center gap-2 p-2">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {getMemberInitials(member)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{getMemberDisplayName(member)}</p>
                        <p className="text-xs text-muted-foreground truncate">{roleLabel(member.role)}</p>
                      </div>
                    </div>
                    {weekCalendar.map((day) => {
                      const hours = getMemberDayHours(member.userId, day.fullDate)
                      const dayLoad = Math.min(100, (hours / DAILY_HOURS_TARGET) * 100)
                      const isDayOverloaded = hours > DAILY_HOURS_TARGET

                      return (
                        <Tooltip key={`${member.$id}-${day.day}`}>
                          <TooltipTrigger asChild>
                            <div
                              className={`p-2 rounded-lg ${day.isToday ? "bg-primary/5" : "bg-muted/30"} ${isDayOverloaded ? "ring-1 ring-destructive/50" : ""}`}
                            >
                              <div className="h-6 bg-secondary rounded overflow-hidden">
                                <div
                                  className={`h-full transition-all ${isDayOverloaded ? "bg-destructive" : dayLoad > 70 ? "bg-neutral-500" : "bg-neutral-500"}`}
                                  style={{ width: `${dayLoad}%` }}
                                />
                              </div>
                              <div className="text-[10px] text-center mt-1 text-muted-foreground min-h-[14px]">
                                {hours > 0 ? `${hours}h` : ""}
                              </div>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>
                              {getMemberDisplayName(member)}: {hours}h on {day.day}
                            </p>
                          </TooltipContent>
                        </Tooltip>
                      )
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Team Members List with Drag-Drop */}
        <div className="grid gap-4 lg:grid-cols-2">
          {team.map((member) => {
            const memberTasks = getMemberTasks(member.userId)
            const weekHours = getMemberWeekHours(member.userId)
            const weeklyLoad = Math.min(100, (weekHours / WEEKLY_HOURS_TARGET) * 100)
            const isOverloaded = weekHours > WEEKLY_HOURS_TARGET
            const isEditing = editingMember === member.$id

            return (
              <Card
                key={member.$id}
                className={isOverloaded ? "border-destructive/50" : ""}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, member.userId)}
              >
                <CardContent className="p-4">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3 flex-1">
                      <Avatar className="h-12 w-12">
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {getMemberInitials(member)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-foreground">{getMemberDisplayName(member)}</h3>
                          {isOverloaded && (
                            <Tooltip>
                              <TooltipTrigger>
                                <AlertTriangle className="h-4 w-4 text-destructive shrink-0" />
                              </TooltipTrigger>
                              <TooltipContent>Overloaded - Consider reassigning tasks</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <Badge variant="outline" className="text-xs mt-1">{roleLabel(member.role)}</Badge>
                        {member.userEmail && (
                          <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                            <Mail className="h-3 w-3 shrink-0" />
                            <span className="truncate">{member.userEmail}</span>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-lg font-bold ${getLoadColor(weeklyLoad)}`}>{weekHours}h</span>
                        <span className="text-[10px] text-muted-foreground">/ {WEEKLY_HOURS_TARGET}h</span>
                      </div>
                      <Progress value={weeklyLoad} className={`h-2 w-20 ${getLoadBg(weeklyLoad)}`} />
                    </div>
                  </div>

                  {/* Edit Form */}
                  {isEditing ? (
                    <div className="space-y-3 mb-4 p-4 rounded-lg bg-muted/50 border">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Role</Label>
                        <Select value={editRole} onValueChange={setEditRole}>
                          <SelectTrigger className="h-8 text-sm">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="lead">Lead</SelectItem>
                            <SelectItem value="member">Member</SelectItem>
                            <SelectItem value="observer">Viewer</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleSaveEdit(member.$id)}
                          disabled={isPending}
                          className="flex-1 h-8 text-xs"
                        >
                          {isPending ? (
                            <>
                              <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                              Saving...
                            </>
                          ) : (
                            <>
                              <Save className="h-3 w-3 mr-1" />
                              Save
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleCancelEdit}
                          className="flex-1 h-8 text-xs"
                        >
                          <X className="h-3 w-3 mr-1" />
                          Cancel
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {/* Stats */}
                  <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4 p-3 bg-muted/30 rounded-lg">
                    <span>
                      <strong className="text-foreground">{memberTasks.length}</strong> tasks assigned
                    </span>
                  </div>

                  {/* Tasks Section */}
                  <div className="space-y-2 mb-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-muted-foreground font-medium">Assigned Tasks ({memberTasks.length})</p>
                    </div>
                    {memberTasks.length > 0 ? (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {memberTasks.slice(0, 5).map((task) => (
                          <div
                            key={task.$id}
                            draggable
                            onDragStart={(event) => handleDragStart(event, task)}
                            onDragEnd={() => setDraggedTask(null)}
                            className="flex items-center gap-2 p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-grab active:cursor-grabbing"
                          >
                            <div
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                task.priority === "high" || task.priority === "urgent"
                                  ? "bg-destructive"
                                  : task.priority === "medium"
                                    ? "bg-neutral-500"
                                    : "bg-muted-foreground"
                              }`}
                            />
                            <span className="text-xs flex-1 truncate">{task.name}</span>
                            <Badge variant="secondary" className="text-[10px] shrink-0">
                              {getProjectName(task.projectId)}
                            </Badge>
                            <Button size="sm" variant="ghost" className="shrink-0"
                              aria-label={`Reassign ${task.name}`} onClick={() => setReassigningTask(task)}>Reassign</Button>
                          </div>
                        ))}
                        {memberTasks.length > 5 && (
                          <p className="text-xs text-muted-foreground text-center py-1">
                            +{memberTasks.length - 5} more tasks
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground text-center py-3 bg-muted/20 rounded">
                        No tasks assigned
                      </p>
                    )}
                  </div>

                  {/* Edit Button */}
                  {!isEditing && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleEditStart(member)}
                      className="w-full h-8 text-xs"
                    >
                      <Edit2 className="h-3 w-3 mr-1" />
                      Edit Role
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
        {reassigningTask && (
        <BoardChangeDialog
          title="Reassign task"
          itemName={reassigningTask.name}
          label="New assignee"
          options={[
            { value: ":unassigned", label: "Unassigned" },
            ...Array.from(new Map(team
              .filter(member => member.userId && member.userId !== reassigningTask.assigneeId)
              .map(member => [member.userId, { value: member.userId, label: getMemberDisplayName(member) }])).values()),
          ]}
          onApply={userId => reassignTask(reassigningTask, userId === ":unassigned" ? "" : userId)}
          onClose={() => setReassigningTask(null)}
        />
      )}
    </div>
    </TooltipProvider>
  )
}
