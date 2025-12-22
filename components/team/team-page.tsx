"use client"

import React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTeam, useTasks, useProjects } from "@/hooks/use-data"
import { updateTeamMember } from "@/lib/appwrite/data-actions"
import type { TeamMember, Task } from "@/lib/appwrite/types"
import { Mail, AlertTriangle, ChevronLeft, ChevronRight, GripVertical, Users, Edit2, Save, X, Loader2 } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

const generateWeekCalendar = () => {
  const today = new Date()
  const startOfWeek = new Date(today)
  startOfWeek.setDate(today.getDate() - today.getDay() + 1)

  return weekDays.map((day, index) => {
    const date = new Date(startOfWeek)
    date.setDate(startOfWeek.getDate() + index)
    return {
      day,
      date: date.getDate(),
      isToday: date.toDateString() === today.toDateString(),
      fullDate: date.toISOString().split("T")[0],
    }
  })
}

export function TeamPage() {
  const { team, isLoading, mutate } = useTeam()
  const { tasks } = useTasks()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [weekOffset, setWeekOffset] = useState(0)
  const [editingMember, setEditingMember] = useState<string | null>(null)
  const [editFormData, setEditFormData] = useState<Partial<TeamMember>>({})
  const [isPending, startTransition] = useTransition()
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)

  const weekCalendar = generateWeekCalendar()

  const getMemberTasks = (memberId: string) => {
    return tasks.filter((t) => t.assigneeId === memberId)
  }

  const getMemberLoad = (memberId: string) => {
    const memberTasks = getMemberTasks(memberId)
    return Math.min(100, memberTasks.length * 15 + 20)
  }

  const getLoadColor = (load: number) => {
    if (load > 85) return "text-destructive"
    if (load > 70) return "text-yellow-500"
    return "text-green-500"
  }

  const getLoadBg = (load: number) => {
    if (load > 85) return "[&>div]:bg-destructive"
    if (load > 70) return "[&>div]:bg-yellow-500"
    return "[&>div]:bg-green-500"
  }

  const handleDragStart = (e: React.DragEvent, task: Task) => {
    setDraggedTask(task)
    e.dataTransfer.effectAllowed = "move"
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleDrop = (e: React.DragEvent, memberId: string) => {
    e.preventDefault()
    if (draggedTask) {
      startTransition(async () => {
        // TODO: Call updateTask server action to change assigneeId
        mutate()
      })
      setDraggedTask(null)
    }
  }

  const handleEditStart = (member: TeamMember) => {
    setEditingMember(member.$id)
    setEditFormData({
      name: member.name,
      role: member.role,
      email: member.email,
    })
  }

  const handleSaveEdit = (memberId: string) => {
    startTransition(async () => {
      try {
        const formData = new FormData()
        if (editFormData.name) formData.append("name", editFormData.name)
        if (editFormData.role) formData.append("role", editFormData.role)

        await updateTeamMember(memberId, formData)
        
        toast({
          title: "Success",
          description: "Team member updated successfully",
        })
        
        setEditingMember(null)
        mutate()
      } catch (error) {
        console.error("Error updating team member:", error)
        toast({
          title: "Error",
          description: "Failed to update team member",
          variant: "destructive",
        })
      }
    })
  }

  const handleCancelEdit = () => {
    setEditingMember(null)
    setEditFormData({})
  }

  const getProjectName = (projectId: string) => {
    const project = projects.find((p) => p.$id === projectId)
    return project?.name || "Unknown"
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Team</h1>
          <p className="text-muted-foreground">Manage team capacity and assignments</p>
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
          <h1 className="text-2xl font-bold text-foreground">Team</h1>
          <p className="text-muted-foreground">Manage team capacity and assignments</p>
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
          <h1 className="text-2xl font-bold text-foreground">Team</h1>
          <p className="text-muted-foreground">Manage team capacity and assignments</p>
        </div>

        {/* Weekly Calendar Header */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Weekly Capacity Overview</CardTitle>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setWeekOffset(weekOffset - 1)}>
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="text-sm text-muted-foreground min-w-[100px] text-center">
                  {weekOffset === 0 ? "This Week" : weekOffset > 0 ? `+${weekOffset} week` : `${weekOffset} week`}
                </span>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setWeekOffset(weekOffset + 1)}>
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
                        <AvatarImage src="/placeholder.svg" alt={member.name} />
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {member.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{member.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{member.role}</p>
                      </div>
                    </div>
                    {weekCalendar.map((day) => {
                      const capacity = getMemberLoad(member.$id)
                      const isOverloaded = capacity > 85

                      return (
                        <Tooltip key={`${member.$id}-${day.day}`}>
                          <TooltipTrigger asChild>
                            <div
                              className={`p-2 rounded-lg ${day.isToday ? "bg-primary/5" : "bg-muted/30"} ${isOverloaded ? "ring-1 ring-destructive/50" : ""}`}
                            >
                              <div className="h-6 bg-secondary rounded overflow-hidden">
                                <div
                                  className={`h-full transition-all ${capacity > 85 ? "bg-destructive" : capacity > 70 ? "bg-yellow-500" : "bg-green-500"}`}
                                  style={{ width: `${Math.min(capacity, 100)}%` }}
                                />
                              </div>
                            </div>
                          </TooltipTrigger>
                          <TooltipContent>
                            <p>
                              {member.name}: {Math.round(capacity)}% capacity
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
            const memberTasks = getMemberTasks(member.$id)
            const load = getMemberLoad(member.$id)
            const isOverloaded = load > 85
            const isEditing = editingMember === member.$id

            return (
              <Card key={member.$id} className={`${isOverloaded ? "border-destructive/50" : ""}`}>
                <CardContent className="p-4">
                  {/* Header */}
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3 flex-1">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src="/placeholder.svg" alt={member.name} />
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {member.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-foreground">{member.name}</h3>
                          {isOverloaded && (
                            <Tooltip>
                              <TooltipTrigger>
                                <AlertTriangle className="h-4 w-4 text-destructive flex-shrink-0" />
                              </TooltipTrigger>
                              <TooltipContent>Overloaded - Consider reassigning tasks</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">{member.role}</p>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                          <Mail className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">{member.email}</span>
                        </div>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-2">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-lg font-bold ${getLoadColor(load)}`}>{load}%</span>
                      </div>
                      <Progress value={load} className={`h-2 w-20 ${getLoadBg(load)}`} />
                    </div>
                  </div>

                  {/* Edit Form */}
                  {isEditing ? (
                    <div className="space-y-3 mb-4 p-4 rounded-lg bg-muted/50 border">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Name</Label>
                        <Input
                          value={editFormData.name || ""}
                          onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                          placeholder="Member name"
                          className="h-8 text-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Role</Label>
                        <Input
                          value={editFormData.role || ""}
                          onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value })}
                          placeholder="e.g. Designer, Developer"
                          className="h-8 text-sm"
                        />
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
                            className="flex items-center gap-2 p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors"
                          >
                            <div
                              className={`h-2 w-2 rounded-full flex-shrink-0 ${
                                task.priority === "high"
                                  ? "bg-destructive"
                                  : task.priority === "medium"
                                    ? "bg-yellow-500"
                                    : "bg-muted-foreground"
                              }`}
                            />
                            <span className="text-xs flex-1 truncate">{task.name}</span>
                            <Badge variant="secondary" className="text-[10px] flex-shrink-0">
                              {getProjectName(task.projectId)}
                            </Badge>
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
                      Edit Member
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </TooltipProvider>
  )
}
