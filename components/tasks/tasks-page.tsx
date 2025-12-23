"use client"

import React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { KanbanSkeleton } from "@/components/dashboard/loading-skeleton"
import { useTasks, useTeam, useProjects } from "@/hooks/use-data"
import { createTask, updateTaskStatus, updateTask, deleteTask } from "@/lib/appwrite/data-actions"
import type { Task } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { taskSchema } from "@/lib/validations/task"
import {
  Plus,
  GripVertical,
  MoreHorizontal,
  Trash2,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Filter,
  Eye,
  Pencil,
  Clock,
  FolderKanban,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

type TaskStatus = "todo" | "in-progress" | "review" | "done"

const statusColumns: { id: TaskStatus; title: string; color: string }[] = [
  { id: "todo", title: "To Do", color: "bg-muted" },
  { id: "in-progress", title: "In Progress", color: "bg-blue-500" },
  { id: "review", title: "Review", color: "bg-yellow-500" },
  { id: "done", title: "Done", color: "bg-green-500" },
]

const priorityColors = {
  high: "bg-destructive",
  medium: "bg-yellow-500",
  low: "bg-muted-foreground",
}

export function TasksPage() {
  const { tasks, isLoading, mutate } = useTasks()
  const { team } = useTeam()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const [filterProject, setFilterProject] = useState<string>("all")
  const [filterAssignee, setFilterAssignee] = useState<string>("all")
  const [filterPriority, setFilterPriority] = useState<string>("all")
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const [formData, setFormData] = useState({
    projectId: "",
    name: "",
    assigneeId: "",
    dueDate: "",
    priority: "medium" as const,
  })

  // View & Edit Task States
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editFormData, setEditFormData] = useState({
    projectId: "",
    name: "",
    assigneeId: "",
    dueDate: "",
    priority: "medium" as "low" | "medium" | "high",
  })

  // Form validation errors
  const [formErrors, setFormErrors] = useState<Record<string, string>>({})
  const [editFormErrors, setEditFormErrors] = useState<Record<string, string>>({})

  const filteredTasks = tasks.filter((task) => {
    const matchesProject = filterProject === "all" || task.projectId === filterProject
    const matchesAssignee = filterAssignee === "all" || task.assigneeId === filterAssignee
    const matchesPriority = filterPriority === "all" || task.priority === filterPriority
    return matchesProject && matchesAssignee && matchesPriority
  })

  const handleDragStart = (e: React.DragEvent, task: Task) => {
    setDraggedTask(task)
    e.dataTransfer.effectAllowed = "move"
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleDrop = async (e: React.DragEvent, newStatus: TaskStatus) => {
    e.preventDefault()
    if (draggedTask && draggedTask.status !== newStatus) {
      startTransition(async () => {
        try {
          const formDataObj = new FormData()
          formDataObj.append("status", newStatus)
          await updateTaskStatus(draggedTask.$id, newStatus)
          await mutate()
          toast({
            title: "Success",
            description: `Task moved to ${newStatus}`,
          })
        } catch (error) {
          toast({
            title: "Error",
            description: "Failed to update task status",
            variant: "destructive",
          })
        }
      })
    }
    setDraggedTask(null)
  }

  const handleCreateTask = async () => {
    // Validate using Zod
    const result = taskSchema.safeParse(formData)

    if (!result.success) {
      const errors: Record<string, string> = {}
      result.error.issues.forEach((issue) => {
        const path = issue.path.join(".")
        errors[path] = issue.message
      })
      setFormErrors(errors)
      toast({
        title: "Validation Error",
        description: Object.values(errors)[0] || "Please check the form fields",
        variant: "destructive",
      })
      return
    }

    setFormErrors({})

    startTransition(async () => {
      try {
        const fd = new FormData()
        fd.append("projectId", formData.projectId)
        fd.append("name", formData.name)
        fd.append("assigneeId", formData.assigneeId)
        fd.append("dueDate", formData.dueDate)
        fd.append("priority", formData.priority)

        await createTask(fd)
        await mutate()

        setFormData({
          projectId: "",
          name: "",
          assigneeId: "",
          dueDate: "",
          priority: "medium",
        })
        setCreateDialogOpen(false)

        toast({
          title: "Success",
          description: "Task created successfully",
        })
      } catch (error) {
        console.error("Error creating task:", error)
        toast({
          title: "Error",
          description: "Failed to create task",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteTask = async (taskId: string) => {
    startTransition(async () => {
      try {
        await deleteTask(taskId)
        await mutate()
        toast({
          title: "Success",
          description: "Task deleted successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: "Failed to delete task",
          variant: "destructive",
        })
      }
    })
  }

  const getAssigneeName = (assigneeId: string) => {
    return team.find((m) => m.$id === assigneeId)?.name || "Unassigned"
  }

  const getProjectName = (projectId: string) => {
    return projects.find((p) => p.$id === projectId)?.name || "Unknown"
  }

  const isOverdue = (dueDate: string) => {
    if (!dueDate) return false
    return new Date(dueDate) < new Date()
  }

  const handleViewTask = (task: Task) => {
    setViewingTask(task)
    setViewModalOpen(true)
  }

  const handleEditTask = (task: Task) => {
    setEditingTask(task)
    setEditFormData({
      projectId: task.projectId,
      name: task.name,
      assigneeId: task.assigneeId || "",
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().split("T")[0] : "",
      priority: task.priority,
    })
    setEditModalOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingTask) return

    // Validate using Zod
    const result = taskSchema.safeParse(editFormData)

    if (!result.success) {
      const errors: Record<string, string> = {}
      result.error.issues.forEach((issue) => {
        const path = issue.path.join(".")
        errors[path] = issue.message
      })
      setEditFormErrors(errors)
      toast({
        title: "Validation Error",
        description: Object.values(errors)[0] || "Please check the form fields",
        variant: "destructive",
      })
      return
    }

    setEditFormErrors({})

    startTransition(async () => {
      try {
        const fd = new FormData()
        fd.append("name", editFormData.name)
        fd.append("projectId", editFormData.projectId)
        fd.append("assigneeId", editFormData.assigneeId)
        fd.append("dueDate", editFormData.dueDate)
        fd.append("priority", editFormData.priority)

        await updateTask(editingTask.$id, fd)
        await mutate()
        setEditModalOpen(false)
        setEditingTask(null)
        toast({
          title: "Success",
          description: "Task updated successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update task",
          variant: "destructive",
        })
      }
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Tasks</h1>
          <p className="text-muted-foreground">Manage all tasks across projects</p>
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Tasks</h1>
          <p className="text-muted-foreground">Manage all tasks across projects with Kanban</p>
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-2" />
              New Task
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Create New Task</DialogTitle>
              <DialogDescription>Add a new task and assign it to a team member</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="project">Project *</Label>
                <Select value={formData.projectId} onValueChange={(v) => setFormData({ ...formData, projectId: v })}>
                  <SelectTrigger id="project">
                    <SelectValue placeholder="Select a project" />
                  </SelectTrigger>
                  <SelectContent>
                    {projects.map((p) => (
                      <SelectItem key={p.$id} value={p.$id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">Task Name *</Label>
                <Input
                  id="name"
                  placeholder="e.g., Design homepage mockup"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="assignee">Assign To</Label>
                <Select value={formData.assigneeId || "unassigned"} onValueChange={(v) => setFormData({ ...formData, assigneeId: v === "unassigned" ? "" : v })}>
                  <SelectTrigger id="assignee">
                    <SelectValue placeholder="Select team member" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {team.map((m) => (
                      <SelectItem key={m.$id} value={m.$id}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="priority">Priority</Label>
                  <Select value={formData.priority} onValueChange={(v: any) => setFormData({ ...formData, priority: v })}>
                    <SelectTrigger id="priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="dueDate">Due Date</Label>
                  <Input
                    id="dueDate"
                    type="date"
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setCreateDialogOpen(false)}
                  className="flex-1"
                >
                  Cancel
                </Button>
                <Button onClick={handleCreateTask} disabled={isPending} className="flex-1">
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 mr-2" />
                      Create Task
                    </>
                  )}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 p-4 bg-secondary/30 rounded-lg border">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Filters:</span>
        </div>

        <Select value={filterProject} onValueChange={setFilterProject}>
          <SelectTrigger className="w-40 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.$id} value={p.$id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterAssignee} onValueChange={setFilterAssignee}>
          <SelectTrigger className="w-40 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Assignees</SelectItem>
            {team.map((m) => (
              <SelectItem key={m.$id} value={m.$id}>
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterPriority} onValueChange={setFilterPriority}>
          <SelectTrigger className="w-40 h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            <SelectItem value="low">Low</SelectItem>
            <SelectItem value="medium">Medium</SelectItem>
            <SelectItem value="high">High</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 min-h-[600px]">
        {statusColumns.map((column) => {
          const columnTasks = filteredTasks.filter((t) => t.status === column.id)

          return (
            <div
              key={column.id}
              className="flex flex-col bg-secondary/30 rounded-lg p-4"
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, column.id)}
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <div className={`h-3 w-3 rounded-full ${column.color}`} />
                  <h3 className="font-semibold text-foreground">{column.title}</h3>
                  <Badge variant="secondary" className="text-xs">
                    {columnTasks.length}
                  </Badge>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-auto">
                {columnTasks.length === 0 ? (
                  <div className="flex items-center justify-center h-20 text-muted-foreground text-sm">
                    No tasks
                  </div>
                ) : (
                  columnTasks.map((task) => (
                    <Card
                      key={task.$id}
                      draggable
                      onDragStart={(e) => handleDragStart(e, task)}
                      className={`cursor-grab active:cursor-grabbing transition-all hover:shadow-md border-border ${draggedTask?.$id === task.$id ? "opacity-50 scale-95" : ""
                        } ${isOverdue(task.dueDate) && task.status !== "done" ? "border-destructive/50 bg-destructive/5" : ""}`}
                    >
                      <CardContent className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 flex-1">
                            <GripVertical className="h-3 w-3 text-muted-foreground/50 mt-0.5 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground break-words">{task.name}</p>
                            </div>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-6 w-6 flex-shrink-0">
                                <MoreHorizontal className="h-3 w-3" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => handleViewTask(task)}>
                                <Eye className="h-3 w-3 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleEditTask(task)}>
                                <Pencil className="h-3 w-3 mr-2" />
                                Edit Task
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive"
                                onClick={() => handleDeleteTask(task.$id)}
                              >
                                <Trash2 className="h-3 w-3 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>

                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 ${priorityColors[task.priority]}`}
                          >
                            {task.priority}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {getProjectName(task.projectId).substring(0, 15)}
                          </Badge>
                        </div>

                        {task.assigneeId && (
                          <div className="flex items-center gap-2 text-xs">
                            <Avatar className="h-5 w-5">
                              <AvatarImage src="/placeholder.svg" />
                              <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                                {getAssigneeName(task.assigneeId)
                                  .split(" ")
                                  .map((n) => n[0])
                                  .join("")}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-muted-foreground truncate">{getAssigneeName(task.assigneeId)}</span>
                          </div>
                        )}

                        {task.dueDate && (
                          <div className={`flex items-center gap-1 text-xs ${isOverdue(task.dueDate) && task.status !== "done" ? "text-destructive" : "text-muted-foreground"}`}>
                            <Calendar className="h-3 w-3" />
                            <span>{new Date(task.dueDate).toLocaleDateString()}</span>
                            {isOverdue(task.dueDate) && task.status !== "done" && (
                              <AlertCircle className="h-3 w-3" />
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* View Task Modal */}
      <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          {viewingTask && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-primary" />
                  {viewingTask.name}
                </DialogTitle>
                <DialogDescription>Task Details</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                {/* Status and Priority */}
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      viewingTask.status === "done"
                        ? "default"
                        : viewingTask.status === "in-progress"
                          ? "secondary"
                          : "outline"
                    }
                    className={
                      viewingTask.status === "done"
                        ? "bg-green-500"
                        : viewingTask.status === "in-progress"
                          ? "bg-blue-500"
                          : viewingTask.status === "review"
                            ? "bg-yellow-500"
                            : ""
                    }
                  >
                    {viewingTask.status === "in-progress" ? "In Progress" : viewingTask.status?.charAt(0).toUpperCase() + viewingTask.status?.slice(1)}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      viewingTask.priority === "high"
                        ? "border-destructive text-destructive"
                        : viewingTask.priority === "medium"
                          ? "border-yellow-500 text-yellow-600"
                          : "border-green-500 text-green-600"
                    }
                  >
                    {viewingTask.priority?.toUpperCase()} Priority
                  </Badge>
                </div>

                {/* Project */}
                <div>
                  <Label className="text-sm text-muted-foreground">Project</Label>
                  <p className="mt-1 font-medium flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-primary" />
                    {getProjectName(viewingTask.projectId)}
                  </p>
                </div>

                {/* Assignee */}
                <div>
                  <Label className="text-sm text-muted-foreground">Assigned To</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Avatar className="h-6 w-6">
                      <AvatarImage src="/placeholder.svg" />
                      <AvatarFallback className="text-xs bg-primary/10 text-primary">
                        {getAssigneeName(viewingTask.assigneeId)
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{getAssigneeName(viewingTask.assigneeId)}</span>
                  </div>
                </div>

                {/* Due Date */}
                {viewingTask.dueDate && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Due Date</Label>
                    <p className={`mt-1 font-medium flex items-center gap-2 ${isOverdue(viewingTask.dueDate) && viewingTask.status !== "done" ? "text-destructive" : ""}`}>
                      <Calendar className="h-4 w-4" />
                      {new Date(viewingTask.dueDate).toLocaleDateString("en-IN", {
                        weekday: "long",
                        year: "numeric",
                        month: "long",
                        day: "numeric",
                      })}
                      {isOverdue(viewingTask.dueDate) && viewingTask.status !== "done" && (
                        <Badge variant="destructive" className="ml-2">Overdue</Badge>
                      )}
                    </p>
                  </div>
                )}

                {/* Time Logged */}
                {viewingTask.timeLogged !== undefined && viewingTask.timeLogged > 0 && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Time Logged</Label>
                    <p className="mt-1 font-medium flex items-center gap-2">
                      <Clock className="h-4 w-4" />
                      {viewingTask.timeLogged} hours
                    </p>
                  </div>
                )}

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
                  <div>
                    <span>Created:</span>
                    <p className="font-medium text-foreground">
                      {new Date(viewingTask.$createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <span>Last Updated:</span>
                    <p className="font-medium text-foreground">
                      {new Date(viewingTask.$updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>
                  Close
                </Button>
                <Button onClick={() => {
                  setViewModalOpen(false)
                  handleEditTask(viewingTask)
                }}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit Task
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Task Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Task</DialogTitle>
            <DialogDescription>Update task details</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-project">Project *</Label>
              <Select
                value={editFormData.projectId}
                onValueChange={(v) => setEditFormData({ ...editFormData, projectId: v })}
              >
                <SelectTrigger id="edit-project">
                  <SelectValue placeholder="Select a project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((p) => (
                    <SelectItem key={p.$id} value={p.$id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-name">Task Name *</Label>
              <Input
                id="edit-name"
                placeholder="e.g., Design homepage mockup"
                value={editFormData.name}
                onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-assignee">Assign To</Label>
              <Select
                value={editFormData.assigneeId || "unassigned"}
                onValueChange={(v) => setEditFormData({ ...editFormData, assigneeId: v === "unassigned" ? "" : v })}
              >
                <SelectTrigger id="edit-assignee">
                  <SelectValue placeholder="Select team member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {team.map((m) => (
                    <SelectItem key={m.$id} value={m.$id}>
                      {m.name} ({m.role})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-priority">Priority</Label>
                <Select
                  value={editFormData.priority}
                  onValueChange={(v: "low" | "medium" | "high") => setEditFormData({ ...editFormData, priority: v })}
                >
                  <SelectTrigger id="edit-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-dueDate">Due Date</Label>
                <Input
                  id="edit-dueDate"
                  type="date"
                  value={editFormData.dueDate}
                  onChange={(e) => setEditFormData({ ...editFormData, dueDate: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit} disabled={isPending || !editFormData.name}>
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
