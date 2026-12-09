"use client"

import { toastActionError } from "@/lib/ui/action-error"

import { AuditTimestamps } from "@/components/ui/audit-timestamps"
import { formatLongDate } from "@/lib/dates"

import { useDragMove } from "@/components/delivery/use-drag-move"
import { FormDialog } from "@/components/ui/form-dialog"

import { formatDate, formatDateTime, isOverdueDate, localDateKey } from "@/lib/dates"
import { BoardChangeDialog } from "@/components/delivery/board-change-dialog"
import { relationId } from "@/lib/appwrite/activity-project"
import { PageHeading } from "@/components/ui/page-heading"

import type React from "react"
import { useEffect, useRef, useState, useTransition } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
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
import { useProjects, useClients, useTasks, useProjectComments } from "@/hooks/use-data"
import { createProject, updateProject, deleteProject, addProjectComment, archiveProject, restoreProject } from "@/lib/appwrite/data-actions"
import { Textarea } from "@/components/ui/textarea"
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
  Eye,
  Pencil,
} from "lucide-react"
import { confirmAction, confirmDelete } from "@/lib/ui/confirm"
import { ProjectFormFields, emptyProjectForm, type ProjectFormData } from "@/components/projects/project-form-fields"
import { clientNameFor, humanizeStatus } from "@/lib/ui/status"

type ProjectStatus = "draft" | "active" | "on_hold" | "completed" | "cancelled"

const statusColumns: { id: ProjectStatus; title: string; color: string }[] = [
  { id: "draft", title: "Draft", color: "bg-muted" },
  { id: "active", title: "Active", color: "bg-primary" },
  { id: "on_hold", title: "On Hold", color: "bg-muted-foreground" },
  { id: "completed", title: "Completed", color: "bg-muted-foreground" },
  { id: "cancelled", title: "Cancelled", color: "bg-muted-foreground" },
]

function ProjectCommentsSection({ projectId }: { projectId: string }) {
  const { comments, isLoading, isError, mutate } = useProjectComments(projectId)
  const { toast } = useToast()
  const [commentBody, setCommentBody] = useState("")
  const [isPending, startTransition] = useTransition()
  const listRef = useRef<HTMLDivElement>(null)

  // Keep the newest reply (including your own just-posted one) in view.
  useEffect(() => {
    const el = listRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [comments.length])

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = commentBody.trim()
    if (!body || isPending) return
    startTransition(async () => {
      try {
        await addProjectComment(projectId, body)
      } catch (error) {
        toastActionError(toast, error, "Could not post your reply. Try again.")
        return
      }
      setCommentBody("")
      void mutate()
    })
  }

  return (
    <div className="space-y-3 border-t pt-4">
      <Label className="text-sm text-muted-foreground">Client comments</Label>
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading comments…</p>
      ) : isError ? (
        <div role="alert" className="space-y-2">
          <p className="text-sm text-destructive">Comments could not be loaded.</p>
          <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-8" onClick={() => { void mutate() }}>Try again</Button>
        </div>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">No comments yet. The client will see your reply in their portal.</p>
      ) : (
        <div ref={listRef} className="max-h-64 space-y-2 overflow-y-auto pr-1">
          {comments.map(comment => {
            const isStaff = comment.authorType === "staff"
            return (
              <div key={comment.$id} className={`flex ${isStaff ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-lg border p-3 ${isStaff ? "border-primary/20 bg-primary/10" : "bg-muted/40"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{comment.userName}</span>
                    {isStaff
                      ? <Badge variant="secondary">Agency</Badge>
                      : <Badge variant="outline">Client</Badge>}
                    <span className="text-xs text-muted-foreground">{formatDateTime(comment.$createdAt)}</span>
                  </div>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
                </div>
              </div>
            )
          })}
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-2">
        <Textarea
          aria-label="Reply to client"
          value={commentBody}
          onChange={event => setCommentBody(event.target.value)}
          placeholder="Reply to the client…"
          maxLength={2000}
          rows={3}
        />
        <div className="flex justify-end">
          <Button type="submit" size="sm" className="min-h-11 sm:min-h-8" disabled={isPending || !commentBody.trim()}>
            {isPending ? "Posting…" : "Post reply"}
          </Button>
        </div>
      </form>
    </div>
  )
}

export function ProjectsPage() {
  const { projects, isLoading: projectsLoading, mutate: mutateProjects } = useProjects()
  const { tasks } = useTasks()
  const { clients } = useClients()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState("")
  const [showArchived, setShowArchived] = useState(false)
  const [filterClient, setFilterClient] = useState<string[]>([])
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [movingProject, setMovingProject] = useState<Project | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()

  // View & Edit Project States
  const [viewingProject, setViewingProject] = useState<Project | null>(null)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [editFormState, setEditFormState] = useState<ProjectFormData>(emptyProjectForm)
  const [createFormState, setCreateFormState] = useState<ProjectFormData>(emptyProjectForm)

  const filteredProjects = projects.filter((project) => {
    const clientId = relationId(project.client)
    const clientName = clients.find(client => client.$id === clientId)?.name ?? ""
    const matchesSearch =
      project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientName.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesClient = filterClient.length === 0 || filterClient.includes(clientId || "")
    const matchesStatus = filterStatus.length === 0 || filterStatus.includes(project.status)
    const matchesArchived = showArchived || !project.archivedAt
    return matchesSearch && matchesClient && matchesStatus && matchesArchived
  })

  // ?project= deep link: open the view dialog once the linked project loads.
  const projectDeepLinkHandledRef = useRef(false)
  useEffect(() => {
    if (projectDeepLinkHandledRef.current) return
    const projectId = new URLSearchParams(window.location.search).get("project")
    if (!projectId || projectsLoading) return
    projectDeepLinkHandledRef.current = true
    let cancelled = false
    let settled = false
    void (async () => {
      await Promise.resolve()
      if (cancelled) return
      settled = true
      const found = projects.find(project => project.$id === projectId)
      if (found) setViewingProject(found)
      else toast({ title: "Project not found", description: "The linked project is not in the loaded list." })
      const params = new URLSearchParams(window.location.search)
      params.delete("project")
      const qs = params.toString()
      window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname)
    })()
    return () => {
      cancelled = true
      if (!settled) projectDeepLinkHandledRef.current = false
    }
  }, [projects, projectsLoading, toast])

  const moveProject = async (id: string, status: ProjectStatus) => {
    await updateProject(id, { status })
    void mutateProjects().catch(() => undefined)
    toast({ title: "Project status updated" })
  }

  const { dragged: draggedProject, handleDragStart, handleDragOver, handleDrop, clearDragged } = useDragMove<string, ProjectStatus>({
    onMove: (id, status) => moveProject(id, status),
    isCurrent: (id, status) => projects.find(item => item.$id === id)?.status === status,
    disabled: isPending,
    failureTitle: "Could not move project",
  })

  const getProjectTasks = (projectId: string) => tasks.filter((t) => t.projectId === projectId)
  const getClientName = (clientId: string | null) => clientNameFor(clients, clientId)

  const handleAddProject = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    const data = {
      name: createFormState.name,
      description: createFormState.description || undefined,
      internalNotes: createFormState.internalNotes || undefined,
      clientId: createFormState.clientId || undefined,
      priority: createFormState.priority || "medium",
      startDate: createFormState.startDate || undefined,
      expectedEndDate: createFormState.expectedEndDate || undefined,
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
      } catch (error) {
        toastActionError(toast, error, "Failed to create project")
        return
      }
      setAddDialogOpen(false)
      setCreateFormState(emptyProjectForm)
      toast({ title: "Project created" })
      void mutateProjects()
    })
  }

  const handleDeleteProject = async (id: string) => {
    if (!confirmDelete("this project", "Tasks, invoices and documents that reference it are not removed.")) return
    startTransition(async () => {
      try {
        await deleteProject(id)
      } catch (error) {
        toastActionError(toast, error, "Failed to delete project")
        return
      }
      toast({ title: "Project deleted" })
      void mutateProjects()
    })
  }

  const handleArchiveToggle = (project: Project) => {
    const archiving = !project.archivedAt
    if (archiving && !confirmAction(`Archive "${project.name}"? It will be hidden from project lists until restored.`)) return
    startTransition(async () => {
      try {
        if (archiving) await archiveProject(project.$id)
        else await restoreProject(project.$id)
      } catch (error) {
        toastActionError(toast, error, archiving ? "Failed to archive project" : "Failed to restore project")
        return
      }
      toast({ title: archiving ? "Project archived" : "Project restored" })
      void mutateProjects()
    })
  }

  const handleViewProject = (project: Project) => {
    setViewingProject(project)
  }

  const handleEditProject = (project: Project) => {
    setEditingProject(project)
    setEditFormState({
      name: project.name,
      description: project.description || "",
      internalNotes: project.internalNotes || "",
      clientId: relationId(project.client) ?? "",
      priority: project.priority || "medium",
      startDate: localDateKey(project.startDate),
      expectedEndDate: localDateKey(project.expectedEndDate),
    })
  }

  const handleSaveEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingProject) return

    startTransition(async () => {
      try {
        await updateProject(editingProject.$id, {
          name: editFormState.name,
          description: editFormState.description || null,
          internalNotes: editFormState.internalNotes || null,
          clientId: editFormState.clientId || null,
          priority: editFormState.priority,
          startDate: editFormState.startDate || null,
          expectedEndDate: editFormState.expectedEndDate || null,
        })
      } catch (error) {
        toastActionError(toast, error, "Failed to update project")
        return
      }
      setEditingProject(null)
      toast({ title: "Project updated" })
      void mutateProjects()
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
        <FormDialog
          open={addDialogOpen}
          onOpenChange={setAddDialogOpen}
          title="Create New Project"
          description="Add a new project with full details"
          pending={isPending}
          submitLabel="Create Project"
          pendingLabel="Creating..."
          onSubmit={handleAddProject}
          contentClassName="sm:max-w-[550px] max-h-[90vh] overflow-y-auto"
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New Project</Button></DialogTrigger>}
        >
          <div className="grid gap-4 py-4">
            <ProjectFormFields idPrefix="" values={createFormState} onChange={(patch) => setCreateFormState({ ...createFormState, ...patch })} clients={clients} />
          </div>
        </FormDialog>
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

        <Button
          type="button"
          size="sm"
          variant={showArchived ? "default" : "outline"}
          onClick={() => setShowArchived(current => !current)}
        >
          Show archived ({projects.filter(p => p.archivedAt).length})
        </Button>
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
                        tabIndex={0}
                        onDragStart={(event) => handleDragStart(event, project.$id)}
                        onDragEnd={clearDragged}
                        className={`cursor-grab transition-[box-shadow,opacity,transform] hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [@media(prefers-reduced-motion:reduce)]:transition-none active:cursor-grabbing border-border ${
                          draggedProject === project.$id ? "opacity-50 scale-95" : ""
                        } ${isOverdueDate(project.expectedEndDate) && project.status !== "completed" && project.status !== "cancelled" ? "border-destructive/50" : ""}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <GripVertical className="h-4 w-4 text-muted-foreground/50" />
                                <span className="font-medium text-foreground text-sm flex-1">{project.name}</span>
                                {project.archivedAt && <Badge variant="secondary" className="text-[10px]">Archived</Badge>}
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] ${
                                    project.priority === "urgent" || project.priority === "high"
                                      ? "border-destructive text-destructive"
                                      : project.priority === "medium"
                                        ? "border-muted-foreground text-foreground"
                                        : "border-muted-foreground text-foreground"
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
                                <DropdownMenuItem disabled={isPending} onClick={() => handleArchiveToggle(project)}>
                                  {project.archivedAt ? "Restore project" : "Archive project"}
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
                              <Calendar className={`h-3 w-3 ${isOverdueDate(project.expectedEndDate) && project.status !== "completed" ? "text-destructive" : ""}`} />
                              <span className={isOverdueDate(project.expectedEndDate) && project.status !== "completed" ? "text-destructive" : ""}>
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
                                    onClick={() => setSelectedTask(task)}
                                    className="h-auto w-full justify-start gap-2 p-1.5 text-left"
                                  >
                                    <div
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        task.priority === "high" || task.priority === "urgent"
                                          ? "bg-destructive"
                                          : task.priority === "medium"
                                            ? "bg-muted-foreground"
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
      <Dialog open={!!selectedTask} onOpenChange={open => { if (!open) setSelectedTask(null) }}>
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
                  <Badge variant="outline">{humanizeStatus(selectedTask.status)}</Badge>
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
      <Dialog open={!!viewingProject} onOpenChange={open => { if (!open) setViewingProject(null) }}>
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
                    className={viewingProject.status === "completed" ? "bg-muted-foreground" : viewingProject.status === "active" ? "bg-primary" : ""}
                  >
                    {humanizeStatus(viewingProject.status)}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      viewingProject.priority === "high" || viewingProject.priority === "urgent"
                        ? "border-destructive text-destructive"
                        : viewingProject.priority === "medium"
                          ? "border-muted-foreground text-foreground"
                          : "border-muted-foreground text-foreground"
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

                {viewingProject.internalNotes && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Internal notes (staff only)</Label>
                    <p className="mt-1">{viewingProject.internalNotes}</p>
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
                      <p className={`mt-1 font-medium flex items-center gap-1 ${isOverdueDate(viewingProject.expectedEndDate) && viewingProject.status !== "completed" ? "text-destructive" : ""}`}>
                        <Calendar className="h-4 w-4" />
                        {formatLongDate(viewingProject.expectedEndDate)}
                      </p>
                    </div>
                  )}
                </div>

                <AuditTimestamps createdAt={viewingProject.$createdAt} updatedAt={viewingProject.$updatedAt} />

                <ProjectCommentsSection projectId={viewingProject.$id} />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setViewingProject(null)}>Close</Button>
                <Button onClick={() => { setViewingProject(null); handleEditProject(viewingProject) }}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit Project
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Project Modal */}
      <FormDialog
        open={!!editingProject}
        onOpenChange={open => { if (!open) setEditingProject(null) }}
        title="Edit Project"
        description="Update project details"
        pending={isPending}
        submitDisabled={!editFormState.name}
        submitLabel="Save Changes"
        pendingLabel="Saving..."
        onSubmit={handleSaveEdit}
        contentClassName="sm:max-w-[550px] max-h-[90vh] overflow-y-auto"
      >
        <div className="grid gap-4 py-4">
          <ProjectFormFields idPrefix="edit-" values={editFormState} onChange={(patch) => setEditFormState({ ...editFormState, ...patch })} clients={clients} />
        </div>
      </FormDialog>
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
