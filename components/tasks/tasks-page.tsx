"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { initials } from "@/lib/ui/names"
import { formatDate, formatDateTime } from "@/lib/ui/dates"
import { BoardChangeDialog } from "@/components/delivery/board-change-dialog"
import { PageHeading } from "@/components/ui/page-heading"

import React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
import { useTasks, useWorkspaceStaff, useProjects } from "@/hooks/use-data"
import { createTask, updateTask, deleteTask, getTaskComments, addTaskComment, deleteTaskComment, getTaskDependencies, addTaskDependency, removeTaskDependency } from "@/lib/appwrite/data-actions"
import type { TaskComment, TaskDependency } from "@/lib/appwrite/types"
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
  FolderKanban,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { confirmDelete } from "@/lib/ui/confirm"

type TaskStatusType = "backlog" | "todo" | "in_progress" | "in_review" | "done" | "cancelled"

const statusColumns: { id: TaskStatusType; title: string; color: string }[] = [
  { id: "backlog", title: "Backlog", color: "bg-muted" },
  { id: "todo", title: "To Do", color: "bg-neutral-500" },
  { id: "in_progress", title: "In Progress", color: "bg-neutral-500" },
  { id: "in_review", title: "In Review", color: "bg-neutral-500" },
  { id: "done", title: "Done", color: "bg-neutral-500" },
  { id: "cancelled", title: "Cancelled", color: "bg-neutral-500" },
]

const priorityColors: Record<string, string> = {
  urgent: "bg-destructive",
  high: "bg-destructive",
  medium: "bg-neutral-500",
  low: "bg-muted-foreground",
}

export function TasksPage() {
  const { tasks, isLoading, mutate } = useTasks()
  const { staff } = useWorkspaceStaff()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [movingTask, setMovingTask] = useState<Task | null>(null)
  const [draggedTask, setDraggedTask] = useState<Task | null>(null)
  const [filterProject, setFilterProject] = useState<string>("all")
  const [filterAssignee, setFilterAssignee] = useState<string>("all")
  const [filterPriority, setFilterPriority] = useState<string>("all")
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  const [formData, setFormData] = useState({
    projectId: "",
    name: "",
    description: "",
    assigneeId: "",
    dueDate: "",
    startDate: "",
    priority: "medium" as string,
    estimatedHours: "",
  })

  // View & Edit Task States
  const [viewingTask, setViewingTask] = useState<Task | null>(null)
  const [comments, setComments] = useState<TaskComment[]>([])
  const [commentText, setCommentText] = useState("")
  const [commentsLoading, setCommentsLoading] = useState(false)
  const [dependencies, setDependencies] = useState<TaskDependency[]>([])
  const [dependsOnId, setDependsOnId] = useState("")
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [editingTask, setEditingTask] = useState<Task | null>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editFormData, setEditFormData] = useState({
    projectId: "",
    name: "",
    description: "",
    assigneeId: "",
    dueDate: "",
    startDate: "",
    priority: "medium" as string,
    estimatedHours: "",
  })

  const filteredTasks = tasks.filter((task) => {
    const matchesProject = filterProject === "all" || task.projectId === filterProject
    const matchesAssignee = filterAssignee === "all" || task.assigneeId === filterAssignee
    const matchesPriority = filterPriority === "all" || task.priority === filterPriority
    return matchesProject && matchesAssignee && matchesPriority
  })

  const handleDragStart = (e: React.DragEvent, task: Task) => {
    setDraggedTask(task)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", task.$id)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const moveTask = async (id: string, status: TaskStatusType) => {
    await updateTask(id, { status })
    void mutate().catch(() => undefined)
    toast({ title: "Task status updated" })
  }

  const handleDrop = (event: React.DragEvent, status: TaskStatusType) => {
    event.preventDefault()
    const id = draggedTask?.$id
    setDraggedTask(null)
    if (!id || isPending || tasks.find(item => item.$id === id)?.status === status) return
    startTransition(async () => {
      try {
        await moveTask(id, status)
      } catch {
        toast({ title: "Could not move task", variant: "destructive" })
      }
    })
  }

  const handleCreateTask = async () => {
    const data = {
      projectId: formData.projectId,
      name: formData.name,
      description: formData.description || undefined,
      assigneeId: formData.assigneeId || undefined,
      dueDate: formData.dueDate || undefined,
      startDate: formData.startDate || undefined,
      priority: formData.priority || "medium",
      estimatedHours: formData.estimatedHours ? parseFloat(formData.estimatedHours) : undefined,
    }

    const result = taskSchema.safeParse(data)
    if (!result.success) {
      toast({
        title: "Validation Error",
        description: result.error.issues.map((i) => i.message).join(", "),
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      try {
        await createTask(data)
        await mutate()

        setFormData({
          projectId: "",
          name: "",
          description: "",
          assigneeId: "",
          dueDate: "",
          startDate: "",
          priority: "medium",
          estimatedHours: "",
        })
        setCreateDialogOpen(false)

        toast({
          title: "Success",
          description: "Task created successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to create task",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteTask = async (taskId: string) => {
    if (!confirmDelete("this task", "Its time logs and comments are not removed.")) return
    startTransition(async () => {
      try {
        await deleteTask(taskId)
        await mutate()
        toast({ title: "Task deleted" })
      } catch (error) {
        toast({
          title: "Error",
          description: actionErrorMessage(error, "Failed to delete task"),
          variant: "destructive",
        })
      }
    })
  }

  const getAssigneeName = (assigneeId: string | null) => {
    if (!assigneeId) return "Unassigned"
    return staff.find((m) => m.userId === assigneeId)?.name || "Unassigned"
  }

  const getProjectName = (projectId: string) => {
    return projects.find((p) => p.$id === projectId)?.name || "Unknown"
  }

  const isOverdue = (dueDate: string | null) => {
    if (!dueDate) return false
    return new Date(dueDate) < new Date()
  }

  const loadDependencies = (taskId: string) => {
    startTransition(async () => {
      try {
        setDependencies(await getTaskDependencies(taskId))
      } catch {
        setDependencies([])
      }
    })
  }

  const addDependency = () => {
    if (!viewingTask || !dependsOnId) return
    startTransition(async () => {
      try {
        await addTaskDependency({ taskId: viewingTask.$id, dependsOnTaskId: dependsOnId })
        setDependsOnId("")
        loadDependencies(viewingTask.$id)
      } catch (cause) {
        toast({
          title: "Could not add the dependency",
          description: cause instanceof Error ? cause.message : undefined,
          variant: "destructive",
        })
      }
    })
  }

  const dropDependency = (id: string) => {
    if (!viewingTask) return
    startTransition(async () => {
      try {
        await removeTaskDependency(id)
        loadDependencies(viewingTask.$id)
      } catch (error) {
        toast({ title: "Could not remove the dependency", description: actionErrorMessage(error, "Could not remove the dependency"), variant: "destructive" })
      }
    })
  }

  const openComments = (taskId: string) => {
    setCommentsLoading(true)
    startTransition(async () => {
      try {
        setComments(await getTaskComments(taskId))
      } catch {
        setComments([])
      } finally {
        setCommentsLoading(false)
      }
    })
  }

  const handleViewTask = (task: Task) => {
    setViewingTask(task)
    setViewModalOpen(true)
    setCommentText("")
    setComments([])
    setDependencies([])
    setDependsOnId("")
    openComments(task.$id)
    loadDependencies(task.$id)
  }

  const submitComment = () => {
    const content = commentText.trim()
    if (!content || !viewingTask) return
    startTransition(async () => {
      try {
        await addTaskComment(viewingTask.$id, content)
        setCommentText("")
        openComments(viewingTask.$id)
      } catch (error) {
        toast({ title: "Could not add the comment", description: actionErrorMessage(error, "Could not add the comment"), variant: "destructive" })
      }
    })
  }

  const removeComment = (commentId: string) => {
    if (!viewingTask) return
    startTransition(async () => {
      try {
        await deleteTaskComment(commentId)
        openComments(viewingTask.$id)
      } catch (error) {
        toast({ title: "Could not delete the comment", description: actionErrorMessage(error, "Could not delete the comment"), variant: "destructive" })
      }
    })
  }

  const handleEditTask = (task: Task) => {
    setEditingTask(task)
    setEditFormData({
      projectId: task.projectId,
      name: task.name,
      description: task.description || "",
      assigneeId: task.assigneeId || "",
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().split("T")[0] : "",
      startDate: task.startDate ? new Date(task.startDate).toISOString().split("T")[0] : "",
      priority: task.priority,
      estimatedHours: task.estimatedHours ? String(task.estimatedHours) : "",
    })
    setEditModalOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingTask) return

    startTransition(async () => {
      try {
        await updateTask(editingTask.$id, {
          name: editFormData.name,
          description: editFormData.description || null,
          projectId: editFormData.projectId,
          assigneeId: editFormData.assigneeId || null,
          dueDate: editFormData.dueDate || null,
          startDate: editFormData.startDate || null,
          priority: editFormData.priority,
          estimatedHours: editFormData.estimatedHours ? parseFloat(editFormData.estimatedHours) : null,
        })
        await mutate()
        setEditModalOpen(false)
        setEditingTask(null)
        toast({ title: "Task updated" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update task",
          variant: "destructive",
        })
      }
    })
  }

  const formatStatusLabel = (status: string) => {
    return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div>
          <PageHeading title="Tasks" description="Assignments, priorities, and due dates." />
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Tasks" description="Assignments, priorities, and due dates." />
        </div>
        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4 mr-2" />
              New Task
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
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
                <Label htmlFor="description">Description</Label>
                <textarea
                  id="description"
                  placeholder="Task description"
                  className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="assignee">Assign To</Label>
                <Select
                  value={formData.assigneeId || "unassigned"}
                  onValueChange={(v) => setFormData({ ...formData, assigneeId: v === "unassigned" ? "" : v })}
                >
                  <SelectTrigger id="assignee">
                    <SelectValue placeholder="Select team member" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {staff.map((m) => (
                      <SelectItem key={m.userId} value={m.userId}>
                        {m.name} ({m.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="priority">Priority</Label>
                  <Select value={formData.priority} onValueChange={(v) => setFormData({ ...formData, priority: v })}>
                    <SelectTrigger id="priority">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="estimatedHours">Estimated Hours</Label>
                  <Input
                    id="estimatedHours"
                    type="number"
                    step="0.5"
                    min="0"
                    placeholder="0"
                    value={formData.estimatedHours}
                    onChange={(e) => setFormData({ ...formData, estimatedHours: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="startDate">Start Date</Label>
                  <Input
                    id="startDate"
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  />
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
                <Button variant="outline" onClick={() => setCreateDialogOpen(false)} className="flex-1">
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
            {staff.map((m) => (
              <SelectItem key={m.userId} value={m.userId}>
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
            <SelectItem value="urgent">Urgent</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Kanban Board */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4 min-h-[600px]">
        {statusColumns.map((column) => {
          const columnTasks = filteredTasks.filter((t) => t.status === column.id)

          return (
            <div
              key={column.id}
              role="region" aria-label={column.title}
              className="flex flex-col bg-secondary/30 rounded-lg p-3"
              onDragOver={handleDragOver}
              onDrop={(e) => handleDrop(e, column.id)}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <div className={`h-2 w-2 rounded-full ${column.color}`} />
                  <h3 className="font-semibold text-foreground text-xs">{column.title}</h3>
                  <Badge variant="secondary" className="text-[10px]">
                    {columnTasks.length}
                  </Badge>
                </div>
              </div>

              <div className="flex-1 space-y-3 overflow-auto">
                {columnTasks.length === 0 ? (
                  <div className="flex items-center justify-center h-20 text-muted-foreground text-xs">
                    No tasks
                  </div>
                ) : (
                  columnTasks.map((task) => (
                    <Card
                      key={task.$id}
                      draggable
                      onDragStart={(event) => handleDragStart(event, task)}
                      onDragEnd={() => setDraggedTask(null)}
                      className={`cursor-grab active:cursor-grabbing transition-all hover:shadow-md border-border ${
                        draggedTask?.$id === task.$id ? "opacity-50 scale-95" : ""
                      } ${isOverdue(task.dueDate) && task.status !== "done" && task.status !== "cancelled" ? "border-destructive/50 bg-destructive/5" : ""}`}
                    >
                      <CardContent className="p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-start gap-2 flex-1">
                            <GripVertical className="h-3 w-3 text-muted-foreground/50 mt-0.5 shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-foreground break-words">{task.name}</p>
                            </div>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label={`Actions for ${task.name}`} className="min-h-9 min-w-9 shrink-0">
                                <MoreHorizontal className="h-3 w-3" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => handleViewTask(task)}>
                                <Eye className="h-3 w-3 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem disabled={isPending} onClick={() => setMovingTask(task)}>Change status</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleEditTask(task)}>
                                <Pencil className="h-3 w-3 mr-2" />
                                Edit Task
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteTask(task.$id)}>
                                <Trash2 className="h-3 w-3 mr-2" />
                                Delete
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge
                            variant="outline"
                            className={`text-[10px] px-1.5 ${priorityColors[task.priority] || ""}`}
                          >
                            {task.priority}
                          </Badge>
                          <Badge variant="secondary" className="text-[10px]">
                            {getProjectName(task.projectId).substring(0, 12)}
                          </Badge>
                        </div>

                        {task.assigneeId && (
                          <div className="flex items-center gap-2 text-xs">
                            <Avatar className="h-5 w-5">
                              <AvatarFallback className="text-[10px] bg-primary/10 text-primary">
                                {initials(getAssigneeName(task.assigneeId))}
                              </AvatarFallback>
                            </Avatar>
                            <span className="text-muted-foreground truncate">{getAssigneeName(task.assigneeId)}</span>
                          </div>
                        )}

                        {task.dueDate && (
                          <div
                            className={`flex items-center gap-1 text-xs ${
                              isOverdue(task.dueDate) && task.status !== "done" && task.status !== "cancelled"
                                ? "text-destructive"
                                : "text-muted-foreground"
                            }`}
                          >
                            <Calendar className="h-3 w-3" />
                            <span>{formatDate(task.dueDate)}</span>
                            {isOverdue(task.dueDate) && task.status !== "done" && task.status !== "cancelled" && (
                              <AlertCircle className="h-3 w-3" />
                            )}
                          </div>
                        )}

                        {task.estimatedHours && (
                          <div className="text-[10px] text-muted-foreground">{task.estimatedHours}h estimated</div>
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
                <div className="flex items-center gap-2">
                  <Badge
                    variant={viewingTask.status === "done" ? "default" : "outline"}
                    className={viewingTask.status === "done" ? "bg-neutral-500" : viewingTask.status === "in_progress" ? "bg-neutral-500 text-white" : ""}
                  >
                    {formatStatusLabel(viewingTask.status)}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      viewingTask.priority === "high" || viewingTask.priority === "urgent"
                        ? "border-destructive text-destructive"
                        : viewingTask.priority === "medium"
                          ? "border-neutral-500 text-neutral-600"
                          : "border-neutral-500 text-neutral-600"
                    }
                  >
                    {viewingTask.priority?.toUpperCase()} Priority
                  </Badge>
                </div>

                {viewingTask.description && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Description</Label>
                    <p className="mt-1">{viewingTask.description}</p>
                  </div>
                )}

                <div>
                  <Label className="text-sm text-muted-foreground">Project</Label>
                  <p className="mt-1 font-medium flex items-center gap-2">
                    <FolderKanban className="h-4 w-4 text-primary" />
                    {getProjectName(viewingTask.projectId)}
                  </p>
                </div>

                <div>
                  <Label className="text-sm text-muted-foreground">Assigned To</Label>
                  <div className="flex items-center gap-2 mt-1">
                    <Avatar className="h-6 w-6">
                      <AvatarFallback className="text-xs bg-primary/10 text-primary">
                        {initials(getAssigneeName(viewingTask.assigneeId))}
                      </AvatarFallback>
                    </Avatar>
                    <span className="font-medium">{getAssigneeName(viewingTask.assigneeId)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {viewingTask.dueDate && (
                    <div>
                      <Label className="text-sm text-muted-foreground">Due Date</Label>
                      <p
                        className={`mt-1 font-medium flex items-center gap-2 ${
                          isOverdue(viewingTask.dueDate) && viewingTask.status !== "done" ? "text-destructive" : ""
                        }`}
                      >
                        <Calendar className="h-4 w-4" />
                        {formatDate(viewingTask.dueDate, "en-IN", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  )}

                  {viewingTask.estimatedHours && (
                    <div>
                      <Label className="text-sm text-muted-foreground">Estimated Hours</Label>
                      <p className="mt-1 font-medium">{viewingTask.estimatedHours}h</p>
                    </div>
                  )}
                </div>

                <div className="border-t pt-4">
                  <Label className="text-sm text-muted-foreground">Blocked by</Label>
                  {dependencies.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">Nothing blocks this task.</p>
                  ) : (
                    <ul className="mt-2 divide-y">
                      {dependencies.map(dependency => {
                        const blocking = tasks.find(item => item.$id === dependency.dependsOnTaskId)
                        return (
                          <li key={dependency.$id} className="flex items-center justify-between gap-2 py-2 text-sm">
                            <span className="min-w-0 truncate">
                              {blocking?.name ?? "Another task"}
                              {blocking && <span className="ml-2 text-xs text-muted-foreground">{formatStatusLabel(blocking.status)}</span>}
                            </span>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Remove dependency on ${blocking?.name ?? "task"}`}
                              disabled={isPending}
                              onClick={() => dropDependency(dependency.$id)}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  <div className="mt-3 flex items-end gap-2">
                    <div className="flex-1 space-y-1">
                      <Label htmlFor="depends-on" className="text-xs">Add a task that must finish first</Label>
                      <Select value={dependsOnId} onValueChange={setDependsOnId}>
                        <SelectTrigger id="depends-on"><SelectValue placeholder="Choose a task" /></SelectTrigger>
                        <SelectContent>
                          {tasks
                            .filter(item => item.$id !== viewingTask.$id && !dependencies.some(dep => dep.dependsOnTaskId === item.$id))
                            .map(item => (
                              <SelectItem key={item.$id} value={item.$id}>{item.name}</SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <Button onClick={addDependency} disabled={isPending || !dependsOnId}>Add</Button>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <Label className="text-sm text-muted-foreground">
                    Comments {comments.length > 0 && <span className="ml-1">({comments.length})</span>}
                  </Label>
                  {commentsLoading ? (
                    <p className="mt-2 text-sm text-muted-foreground">Loading comments…</p>
                  ) : comments.length === 0 ? (
                    <p className="mt-2 text-sm text-muted-foreground">No comments yet. Start the thread below.</p>
                  ) : (
                    <ul className="mt-2 divide-y">
                      {comments.map(comment => (
                        <li key={comment.$id} className="flex items-start gap-2 py-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs text-muted-foreground">
                              {comment.userName || "Someone"} · {formatDateTime(comment.$createdAt)}
                            </p>
                            <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{comment.content}</p>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Delete comment by ${comment.userName || "someone"}`}
                            disabled={isPending}
                            onClick={() => removeComment(comment.$id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-3 flex items-end gap-2">
                    <Textarea
                      value={commentText}
                      onChange={event => setCommentText(event.target.value)}
                      placeholder="Add a comment…"
                      rows={2}
                      aria-label="New comment"
                      className="flex-1"
                    />
                    <Button onClick={submitComment} disabled={isPending || !commentText.trim()}>
                      {isPending ? "Saving…" : "Comment"}
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
                  <div>
                    <span>Created:</span>
                    <p className="font-medium text-foreground">{formatDate(viewingTask.$createdAt)}</p>
                  </div>
                  <div>
                    <span>Last Updated:</span>
                    <p className="font-medium text-foreground">{formatDate(viewingTask.$updatedAt)}</p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>
                  Close
                </Button>
                <Button
                  onClick={() => {
                    setViewModalOpen(false)
                    handleEditTask(viewingTask)
                  }}
                >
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
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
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
              <Label htmlFor="edit-description">Description</Label>
              <textarea
                id="edit-description"
                className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                rows={2}
                value={editFormData.description}
                onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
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
                  {staff.map((m) => (
                    <SelectItem key={m.userId} value={m.userId}>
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
                  onValueChange={(v) => setEditFormData({ ...editFormData, priority: v })}
                >
                  <SelectTrigger id="edit-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="edit-estimatedHours">Estimated Hours</Label>
                <Input
                  id="edit-estimatedHours"
                  type="number"
                  step="0.5"
                  min="0"
                  value={editFormData.estimatedHours}
                  onChange={(e) => setEditFormData({ ...editFormData, estimatedHours: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-startDate">Start Date</Label>
                <Input
                  id="edit-startDate"
                  type="date"
                  value={editFormData.startDate}
                  onChange={(e) => setEditFormData({ ...editFormData, startDate: e.target.value })}
                />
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
      {movingTask && (
        <BoardChangeDialog
          title="Change task status"
          itemName={movingTask.name}
          label="New status"
          options={statusColumns.filter(column => column.id !== movingTask.status).map(column => ({ value: column.id, label: column.title }))}
          onApply={status => moveTask(movingTask.$id, status)}
          onClose={() => setMovingTask(null)}
        />
      )}
    </div>
  )
}
