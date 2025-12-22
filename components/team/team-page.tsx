"use client"

import React from "react"

import type { ReactElement } from "react"
import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTeam, useTasks, useProjects } from "@/hooks/use-data"
import type { Task } from "@/lib/appwrite/types"
import { Mail, AlertTriangle, ChevronLeft, ChevronRight, GripVertical, Users } from "lucide-react"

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

export function TeamPage(): ReactElement {
  const { team, isLoading } = useTeam()
  const { tasks, mutate: mutateTasks } = useTasks()
  const { projects } = useProjects()

  const [weekOffset, setWeekOffset] = useState(0)
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const [isPending, startTransition] = useTransition()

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
      // Update task assignment via server action would go here
      startTransition(() => {
        // TODO: Call updateTask server action to change assigneeId
        mutateTasks()
      })
      setDraggedTask(null)
    }
  }

  const getProjectName = (projectId: string) => {
    const project = projects.find((p) => p.$id === projectId)
    return project?.name || "Unknown Project"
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
              <CardTitle className="text-base">Weekly Capacity</CardTitle>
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

            return (
              <Card
                key={member.$id}
                className={`${isOverloaded ? "border-destructive/50" : ""}`}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, member.$id)}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-12 w-12">
                        <AvatarImage src="/placeholder.svg" alt={member.name} />
                        <AvatarFallback className="bg-primary/10 text-primary">
                          {member.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-semibold text-foreground">{member.name}</h3>
                          {isOverloaded && (
                            <Tooltip>
                              <TooltipTrigger>
                                <AlertTriangle className="h-4 w-4 text-destructive" />
                              </TooltipTrigger>
                              <TooltipContent>Overloaded - Consider reassigning tasks</TooltipContent>
                            </Tooltip>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground">{member.role}</p>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                          <Mail className="h-3 w-3" />
                          {member.email}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`text-lg font-bold ${getLoadColor(load)}`}>{load}%</span>
                      </div>
                      <Progress value={load} className={`h-2 w-20 ${getLoadBg(load)}`} />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-sm text-muted-foreground mb-3">
                    <span>
                      <strong className="text-foreground">{memberTasks.length}</strong> tasks
                    </span>
                    <span>
                      <strong className="text-foreground">₹{member.hourlyRate || 50}</strong>/hr
                    </span>
                  </div>

                  {/* Assigned Tasks */}
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground font-medium">Assigned Tasks</p>
                    {memberTasks.length > 0 ? (
                      memberTasks.slice(0, 3).map((task) => (
                        <div
                          key={task.$id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, task)}
                          className="flex items-center gap-2 p-2 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-grab active:cursor-grabbing"
                        >
                          <GripVertical className="h-4 w-4 text-muted-foreground/50" />
                          <div
                            className={`h-2 w-2 rounded-full ${task.priority === "high" ? "bg-destructive" : task.priority === "medium" ? "bg-yellow-500" : "bg-muted-foreground"}`}
                          />
                          <span className="text-sm flex-1 truncate">{task.name}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {getProjectName(task.projectId)}
                          </Badge>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground text-center py-2">No tasks assigned</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>
    </TooltipProvider>
  )
}
