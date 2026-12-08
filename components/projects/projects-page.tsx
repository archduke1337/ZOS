"use client"

import { formatDate } from "@/lib/dates"
import { BoardChangeDialog } from "@/components/delivery/board-change-dialog"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import type React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  NONE_SELECT_VALUE,
  NoneSelectItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuCheckboxItem,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { KanbanSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTasks } from "@/hooks/use-data"
import { createProject, updateProject, deleteProject } from "@/lib/appwrite/data-actions"
import type { Task, Project } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { projectSchema } from "@/lib/validations/project"
import {
  Search,
  Filter,
  Plus,
  MoreHorizontal,
  Calendar,
  GripVertical,
  FolderKanban,
  Loader2,
  Eye,
  Pencil,
} from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { clientNameFor } from "@/lib/ui/status"

type ProjectStatus = "draft" | "active" | "on_hold" | "completed" | "cancelled"

const statusColumns: { id: ProjectStatus; title: string; color: string }[] = [
  { id: "draft", title: "Draft", color: "bg-muted" },
  { id: "active", title: "Active", color: "bg-primary" },
  { id: "on_hold", title: "On Hold", color: "bg-neutral-500" },
  { id: "completed", title: "Completed", color: "bg-neutral-500" },
  { id: "cancelled", title: "Cancelled", color: "bg-neutral-500" },
]

export function ProjectsPage() {
  const { projects, isLoading: projectsLoading, mutate: mutateProjects } = useProjects()
  const { tasks } = useTasks()
  const { clients } = useClients()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState("")
  const [filterClient, setFilterClient] = useState<string[]>([])
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [movingProject, setMovingProject] = useState<Project | null>(null)
  const [draggedProject, setDraggedProject] = useState<string | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  // View & Edit Project States
  const [viewingProject, setViewingProject] = useState<Project | null>(null)
  const [viewModalOpen, setViewModalOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editFormState, setEditFormState] = useState({
    name: "",
    description: "",
    clientId: "",
    priority: "medium" as string,
    startDate: "",
    expectedEndDate: "",
  })

  const filteredProjects = projects.filter((project) => {
    const clientId = relationId(project.client)
    const clientName = clients.find(client => client.$id === clientId)?.name ?? ""
    const matchesSearch =
      project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientName.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesClient = filterClient.length === 0 || filterClient.includes(clientId || "")
    const matchesStatus = filterStatus.length === 0 || filterStatus.includes(project.status)
    return matchesSearch && matchesClient && matchesStatus
  })

  const handleDragStart = (e: React.DragEvent, projectId: string) => {
    setDraggedProject(projectId)
    e.dataTransfer.effectAllowed = "move"
    e.dataTransfer.setData("text/plain", projectId)
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const moveProject = async (id: string, status: ProjectStatus) => {
    await updateProject(id, { status })
    void mutateProjects().catch(() => undefined)
    toast({ title: "Project status updated" })
  }

  const handleDrop = (event: React.DragEvent, status: ProjectStatus) => {
    event.preventDefault()
    const id = draggedProject
    setDraggedProject(null)
    if (!id || isPending || projects.find(item => item.$id === id)?.status === status) return
    startTransition(async () => {
      try {
        await moveProject(id, status)
      } catch (error) {
        toast({ title: "Could not move project", description: actionErrorMessage(error, "Could not move project"), variant: "destructive" })
      }
    })
  }

  const getProjectTasks = (projectId: string) => tasks.filter((t) => t.projectId === projectId)
  const getClientName = (clientId: string | null) => clientNameFor(clients, clientId)
  const isOverdue = (date: string | null) => date ? new Date(date) < new Date() : false

  const handleAddProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const formData = new FormData(form)

    const data = {
      name: formData.get("name") as string,
      description: (formData.get("description") as string) || undefined,
      clientId: (formData.get("clientId") as string) || undefined,
      priority: (formData.get("priority") as string) || "medium",
      startDate: (formData.get("startDate") as string) || undefined,
      expectedEndDate: (formData.get("expectedEndDate") as string) || undefined,
    }

    const result = projectSchema.safeParse(data)
    if (!result.success) {
      toast({
        title: "Validation Error",
        description: result.error.issues.map(i => i.message).join(", "),
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      try {
        await createProject(data)
        await mutateProjects()
        setAddDialogOpen(false)
        form.reset()
        toast({ title: "Project created" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to create project",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteProject = async (id: string) => {
    if (!confirmDelete("this project", "Tasks, invoices and documents that reference it are not removed.")) return
    startTransition(async () => {
      try {
        await deleteProject(id)
        await mutateProjects()
        toast({ title: "Project deleted" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete project",
          variant: "destructive",
        })
      }
    })
  }

  const handleViewProject = (project: Project) => {
    setViewingProject(project)
    setViewModalOpen(true)
  }

  const handleEditProject = (project: Project) => {
    setEditingProject(project)
    setEditFormState({
      name: project.name,
      description: project.description || "",
      clientId: relationId(project.client) ?? "",
      priority: project.priority || "medium",
      startDate: project.startDate ? new Date(project.startDate).toISOString().split("T")[0] : "",
      expectedEndDate: project.expectedEndDate ? new Date(project.expectedEndDate).toISOString().split("T")[0] : "",
    })
    setEditModalOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingProject) return

    startTransition(async () => {
      try {
        await updateProject(editingProject.$id, {
          name: editFormState.name,
          description: editFormState.description || null,
          clientId: editFormState.clientId || null,
          priority: editFormState.priority,
          startDate: editFormState.startDate || null,
          expectedEndDate: editFormState.expectedEndDate || null,
        })
        await mutateProjects()
        setEditModalOpen(false)
        setEditingProject(null)
        toast({ title: "Project updated" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update project",
          variant: "destructive",
        })
      }
    })
  }

  if (projectsLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
          <div>
            <PageHeading title="Projects" description="Client engagements and delivery status." />
          </div>
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Projects" description="Client engagements and delivery status." />
        </div>
        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
            <form onSubmit={handleAddProject}>
              <DialogHeader>
                <DialogTitle>Create New Project</DialogTitle>
                <DialogDescription>Add a new project with full details</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Project Name *</Label>
                  <Input id="name" name="name" placeholder="Enter project name" required />
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <textarea
                    id="description"
                    name="description"
                    placeholder="Project description"
                    className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                    rows={2}
                  />
                </div>

                <div className="grid gap-2">
                  <Label>Client</Label>
                  <Select name="clientId">
                    <SelectTrigger>
                      <SelectValue placeholder="Select client" />
                    </SelectTrigger>
                    <SelectContent>
                      {clients.map((client) => (
                        <SelectItem key={client.$id} value={client.$id}>
                          {client.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label>Priority</Label>
                    <Select name="priority" defaultValue="medium">
                      <SelectTrigger>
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
                  <div className="grid gap-2">
                    <Label htmlFor="startDate">Start Date</Label>
                    <Input id="startDate" name="startDate" type="date" />
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="expectedEndDate">Expected End Date</Label>
                  <Input id="expectedEndDate" name="expectedEndDate" type="date" />
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="mr-2 h-4 w-4" />
                      Create Project
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search projects..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              <Filter className="h-4 w-4" />
              Client
              {filterClient.length > 0 && (
                <Badge variant="secondary" className="ml-1">{filterClient.length}</Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Filter by Client</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {clients.map((client) => (
              <DropdownMenuCheckboxItem
                key={client.$id}
                checked={filterClient.includes(client.$id)}
                onCheckedChange={(checked) => {
                  setFilterClient((prev) => (checked ? [...prev, client.$id] : prev.filter((id) => id !== client.$id)))
                }}
              >
                {client.name}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              <Filter className="h-4 w-4" />
              Status
              {filterStatus.length > 0 && (
                <Badge variant="secondary" className="ml-1">{filterStatus.length}</Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Filter by Status</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {statusColumns.map((status) => (
              <DropdownMenuCheckboxItem
                key={status.id}
                checked={filterStatus.includes(status.id)}
                onCheckedChange={(checked) => {
                  setFilterStatus((prev) => (checked ? [...prev, status.id] : prev.filter((s) => s !== status.id)))
                }}
              >
                {status.title}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {projects.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <FolderKanban className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No projects yet</h3>
          <p className="text-muted-foreground mb-4">Create your first project to start tracking work.</p>
          <Button onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Your First Project
          </Button>
        </Card>
      ) : (
        /* Kanban Board */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-4 min-h-[600px]">
          {statusColumns.map((column) => {
            const columnProjects = filteredProjects.filter((p) => p.status === column.id)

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
                    <h3 className="font-semibold text-foreground text-sm">{column.title}</h3>
                    <Badge variant="secondary" className="text-xs">{columnProjects.length}</Badge>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-auto">
                  {columnProjects.map((project) => {
                    const projectTasks = getProjectTasks(project.$id)

                    return (
                      <Card
                        key={project.$id}
                        draggable
                        onDragStart={(event) => handleDragStart(event, project.$id)}
                        onDragEnd={() => setDraggedProject(null)}
                        className={`cursor-grab active:cursor-grabbing transition-all hover:shadow-md border-border ${
                          draggedProject === project.$id ? "opacity-50 scale-95" : ""
                        } ${isOverdue(project.expectedEndDate) && project.status !== "completed" && project.status !== "cancelled" ? "border-destructive/50" : ""}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <GripVertical className="h-4 w-4 text-muted-foreground/50" />
                                <span className="font-medium text-foreground text-sm flex-1">{project.name}</span>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] ${
                                    project.priority === "urgent" || project.priority === "high"
                                      ? "border-destructive text-destructive"
                                      : project.priority === "medium"
                                        ? "border-neutral-500 text-neutral-600"
                                        : "border-neutral-500 text-neutral-600"
                                  }`}
                                >
                                  {project.priority?.toUpperCase() || "MEDIUM"}
                                </Badge>
                              </div>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" aria-label={`Actions for ${project.name}`} className="min-h-9 min-w-9">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleViewProject(project)}>
                                  <Eye className="h-4 w-4 mr-2" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuItem disabled={isPending} onClick={() => setMovingProject(project)}>Change status</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleEditProject(project)}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Edit Project
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteProject(project.$id)}>
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>

                          <p className="text-xs text-muted-foreground mb-2">{getClientName(relationId(project.client))}</p>

                          {project.description && (
                            <p className="text-xs text-muted-foreground mb-2 line-clamp-2">{project.description}</p>
                          )}

                          {/* End Date */}
                          {project.expectedEndDate && (
                            <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                              <Calendar className={`h-3 w-3 ${isOverdue(project.expectedEndDate) && project.status !== "completed" ? "text-destructive" : ""}`} />
                              <span className={isOverdue(project.expectedEndDate) && project.status !== "completed" ? "text-destructive" : ""}>
                                {formatDate(project.expectedEndDate)}
                              </span>
                            </div>
                          )}

                          {/* Tasks Preview */}
                          {projectTasks.length > 0 && (
                            <div className="border-t border-border pt-2 mt-2">
                              <div className="flex items-center justify-between text-xs mb-2">
                                <span className="text-muted-foreground">Tasks</span>
                                <span className="text-primary">
                                  {projectTasks.filter((t) => t.status === "done").length}/{projectTasks.length}
                                </span>
                              </div>
                              <div className="space-y-1">
                                {projectTasks.slice(0, 2).map((task) => (
                                  <Button variant="ghost" size="sm"
                                    key={task.$id}
                                    onClick={() => { setSelectedTask(task); setTaskModalOpen(true) }}
                                    className="h-auto w-full justify-start gap-2 p-1.5 text-left"
                                  >
                                    <div
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        task.priority === "high" || task.priority === "urgent"
                                          ? "bg-destructive"
                                          : task.priority === "medium"
                                            ? "bg-neutral-500"
                                            : "bg-muted-foreground"
                                      }`}
                                    />
                                    <span className="text-xs text-foreground truncate flex-1">{task.name}</span>
                                  </Button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
                            <span className="text-[10px] text-muted-foreground">
                              Updated {formatDate(project.$updatedAt)}
                            </span>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Task Detail Modal */}
      <Dialog open={taskModalOpen} onOpenChange={setTaskModalOpen}>
        <DialogContent className="sm:max-w-[500px]">
          {selectedTask && (
            <>
              <DialogHeader>
                <DialogTitle>{selectedTask.name}</DialogTitle>
                <DialogDescription>Task Details</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="flex items-center gap-4">
                  <Badge
                    variant={
                      selectedTask.priority === "high" || selectedTask.priority === "urgent"
                        ? "destructive"
                        : selectedTask.priority === "medium"
                          ? "default"
                          : "secondary"
                    }
                  >
                    {selectedTask.priority} priority
                  </Badge>
                  <Badge variant="outline">{selectedTask.status.replace("_", " ")}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Due Date:</span>
                    <p className="font-medium">
                      {selectedTask.dueDate ? formatDate(selectedTask.dueDate) : "No due date"}
                    </p>
                  </div>
                  {selectedTask.estimatedHours && (
                    <div>
                      <span className="text-muted-foreground">Estimated Hours:</span>
                      <p className="font-medium">{selectedTask.estimatedHours}h</p>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* View Project Modal */}
      <Dialog open={viewModalOpen} onOpenChange={setViewModalOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          {viewingProject && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <FolderKanban className="h-5 w-5 text-primary" />
                  {viewingProject.name}
                </DialogTitle>
                <DialogDescription>Project Details</DialogDescription>
              </DialogHeader>
              <div className="py-4 space-y-4">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={viewingProject.status === "completed" ? "default" : viewingProject.status === "active" ? "secondary" : "outline"}
                    className={viewingProject.status === "completed" ? "bg-neutral-500" : viewingProject.status === "active" ? "bg-primary" : ""}
                  >
                    {viewingProject.status.replace("_", " ")}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      viewingProject.priority === "high" || viewingProject.priority === "urgent"
                        ? "border-destructive text-destructive"
                        : viewingProject.priority === "medium"
                          ? "border-neutral-500 text-neutral-600"
                          : "border-neutral-500 text-neutral-600"
                    }
                  >
                    {viewingProject.priority?.toUpperCase()} Priority
                  </Badge>
                </div>

                {viewingProject.description && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Description</Label>
                    <p className="mt-1">{viewingProject.description}</p>
                  </div>
                )}

                <div>
                  <Label className="text-sm text-muted-foreground">Client</Label>
                  <p className="mt-1 font-medium">{getClientName(relationId(viewingProject.client))}</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  {viewingProject.expectedEndDate && (
                    <div>
                      <Label className="text-sm text-muted-foreground">Expected End Date</Label>
                      <p className={`mt-1 font-medium flex items-center gap-1 ${isOverdue(viewingProject.expectedEndDate) && viewingProject.status !== "completed" ? "text-destructive" : ""}`}>
                        <Calendar className="h-4 w-4" />
                        {formatDate(viewingProject.expectedEndDate, "en-IN", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </p>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
                  <div>
                    <span>Created:</span>
                    <p className="font-medium text-foreground">{formatDate(viewingProject.$createdAt)}</p>
                  </div>
                  <div>
                    <span>Last Updated:</span>
                    <p className="font-medium text-foreground">{formatDate(viewingProject.$updatedAt)}</p>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewModalOpen(false)}>Close</Button>
                <Button onClick={() => { setViewModalOpen(false); handleEditProject(viewingProject) }}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit Project
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Project Modal */}
      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Project</DialogTitle>
            <DialogDescription>Update project details</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-name">Project Name *</Label>
              <Input
                id="edit-name"
                value={editFormState.name}
                onChange={(e) => setEditFormState({ ...editFormState, name: e.target.value })}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-description">Description</Label>
              <textarea
                id="edit-description"
                value={editFormState.description}
                onChange={(e) => setEditFormState({ ...editFormState, description: e.target.value })}
                className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                rows={2}
              />
            </div>

            <div className="grid gap-2">
              <Label>Client</Label>
              <Select
                value={editFormState.clientId || "none"}
                onValueChange={(value) =>
                  setEditFormState({ ...editFormState, clientId: value === NONE_SELECT_VALUE ? "" : value })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="No client" />
                </SelectTrigger>
                <SelectContent>
                  <NoneSelectItem>No Client</NoneSelectItem>
                  {clients.map((client) => (
                    <SelectItem key={client.$id} value={client.$id}>
                      {client.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label>Priority</Label>
                <Select
                  value={editFormState.priority}
                  onValueChange={(v) => setEditFormState({ ...editFormState, priority: v })}
                >
                  <SelectTrigger>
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
              <div className="grid gap-2">
                <Label htmlFor="edit-startDate">Start Date</Label>
                <Input
                  id="edit-startDate"
                  type="date"
                  value={editFormState.startDate}
                  onChange={(e) => setEditFormState({ ...editFormState, startDate: e.target.value })}
                />
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-endDate">Expected End Date</Label>
              <Input
                id="edit-endDate"
                type="date"
                value={editFormState.expectedEndDate}
                onChange={(e) => setEditFormState({ ...editFormState, expectedEndDate: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveEdit} disabled={isPending || !editFormState.name}>
              {isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {movingProject && (
        <BoardChangeDialog
          title="Change project status"
          itemName={movingProject.name}
          label="New status"
          options={statusColumns.filter(column => column.id !== movingProject.status).map(column => ({ value: column.id, label: column.title }))}
          onApply={status => moveProject(movingProject.$id, status)}
          onClose={() => setMovingProject(null)}
        />
      )}
    </div>
  )
}
