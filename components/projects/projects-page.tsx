"use client"

import type React from "react"
import { useState, useTransition } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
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
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import { KanbanSkeleton } from "@/components/dashboard/loading-skeleton"
import { useProjects, useClients, useTasks } from "@/hooks/use-data"
import { createProject, updateProjectStatus, deleteProject } from "@/lib/appwrite/data-actions"
import type { Task } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import {
  Search,
  Filter,
  Plus,
  MoreHorizontal,
  Calendar,
  DollarSign,
  GripVertical,
  FolderKanban,
  Loader2,
} from "lucide-react"

type ProjectStatus = "todo" | "in-progress" | "review" | "done"

const statusColumns: { id: ProjectStatus; title: string; color: string }[] = [
  { id: "todo", title: "To Do", color: "bg-muted" },
  { id: "in-progress", title: "In Progress", color: "bg-primary" },
  { id: "review", title: "Review", color: "bg-yellow-500" },
  { id: "done", title: "Done", color: "bg-green-500" },
]

export function ProjectsPage() {
  const { projects, isLoading: projectsLoading, mutate: mutateProjects } = useProjects()
  const { tasks, mutate: mutateTasks } = useTasks()
  const { clients } = useClients()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState("")
  const [filterClient, setFilterClient] = useState<string[]>([])
  const [filterService, setFilterService] = useState<string[]>([])
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [draggedProject, setDraggedProject] = useState<string | null>(null)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [taskModalOpen, setTaskModalOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [selectedServices, setSelectedServices] = useState<string[]>([])
  const [selectedClientId, setSelectedClientId] = useState("")
  const [isPending, startTransition] = useTransition()

  const filteredProjects = projects.filter((project) => {
    const clientName = clients.find((c) => c.$id === project.clientId)?.name || ""
    const matchesSearch =
      project.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      clientName.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesClient = filterClient.length === 0 || filterClient.includes(project.clientId)
    const matchesService = filterService.length === 0 || project.services?.some((s) => filterService.includes(s))
    const matchesStatus = filterStatus.length === 0 || filterStatus.includes(project.status)
    return matchesSearch && matchesClient && matchesService && matchesStatus
  })

  const handleDragStart = (e: React.DragEvent, projectId: string) => {
    setDraggedProject(projectId)
    e.dataTransfer.effectAllowed = "move"
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleDrop = async (e: React.DragEvent, newStatus: ProjectStatus) => {
    e.preventDefault()
    if (draggedProject) {
      startTransition(async () => {
        try {
          await updateProjectStatus(draggedProject, newStatus)
          await mutateProjects()
          toast({
            title: "Success",
            description: "Project status updated",
          })
        } catch (error) {
          toast({
            title: "Error",
            description: error instanceof Error ? error.message : "Failed to update project",
            variant: "destructive",
          })
        }
      })
      setDraggedProject(null)
    }
  }

  const getProjectTasks = (projectId: string) => {
    return tasks.filter((t) => t.projectId === projectId)
  }

  const getClientName = (clientId: string) => {
    return clients.find((c) => c.$id === clientId)?.name || "Unknown Client"
  }

  const isOverdue = (deadline: string) => new Date(deadline) < new Date()

  const handleAddProject = async (formData: FormData) => {
    selectedServices.forEach((s) => formData.append("services", s))
    formData.set("clientId", selectedClientId)

    startTransition(async () => {
      try {
        await createProject(formData)
        await mutateProjects()
        setAddDialogOpen(false)
        setSelectedServices([])
        setSelectedClientId("")
        toast({
          title: "Success",
          description: "Project created successfully",
        })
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
    startTransition(async () => {
      try {
        await deleteProject(id)
        await mutateProjects()
        toast({
          title: "Success",
          description: "Project deleted successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete project",
          variant: "destructive",
        })
      }
    })
  }

  if (projectsLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Projects</h1>
            <p className="text-muted-foreground">Manage your projects with drag-and-drop Kanban</p>
          </div>
        </div>
        <KanbanSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Projects</h1>
          <p className="text-muted-foreground">Manage your projects with drag-and-drop Kanban</p>
        </div>
        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              New Project
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <form action={handleAddProject}>
              <DialogHeader>
                <DialogTitle>Create New Project</DialogTitle>
                <DialogDescription>Add a new project to your dashboard</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Project Name</Label>
                  <Input id="name" name="name" placeholder="Enter project name" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="client">Client</Label>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="outline" className="w-full justify-start bg-transparent">
                        {selectedClientId ? clients.find((c) => c.$id === selectedClientId)?.name : "Select client"}
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent className="w-full">
                      {clients.map((client) => (
                        <DropdownMenuItem key={client.$id} onClick={() => setSelectedClientId(client.$id)}>
                          {client.name}
                        </DropdownMenuItem>
                      ))}
                      {clients.length === 0 && <DropdownMenuItem disabled>No clients yet</DropdownMenuItem>}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <div className="grid gap-2">
                  <Label>Services</Label>
                  <div className="flex flex-wrap gap-2">
                    {["Web Dev", "App Dev", "Marketing"].map((service) => (
                      <label key={service} className="flex items-center gap-2">
                        <Checkbox
                          checked={selectedServices.includes(service)}
                          onCheckedChange={(checked) => {
                            setSelectedServices((prev) =>
                              checked ? [...prev, service] : prev.filter((s) => s !== service),
                            )
                          }}
                        />
                        <span className="text-sm">{service}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="budget">Budget</Label>
                    <Input id="budget" name="budget" type="number" placeholder="₹0" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="deadline">Deadline</Label>
                    <Input id="deadline" name="deadline" type="date" required />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  type="submit"
                  className="bg-primary hover:bg-primary/90"
                  disabled={isPending || !selectedClientId}
                >
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    "Create Project"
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
                <Badge variant="secondary" className="ml-1">
                  {filterClient.length}
                </Badge>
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
              Service
              {filterService.length > 0 && (
                <Badge variant="secondary" className="ml-1">
                  {filterService.length}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Filter by Service</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {["Web Dev", "App Dev", "Marketing"].map((service) => (
              <DropdownMenuCheckboxItem
                key={service}
                checked={filterService.includes(service)}
                onCheckedChange={(checked) => {
                  setFilterService((prev) => (checked ? [...prev, service] : prev.filter((s) => s !== service)))
                }}
              >
                {service}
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
                <Badge variant="secondary" className="ml-1">
                  {filterStatus.length}
                </Badge>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 min-h-[600px]">
          {statusColumns.map((column) => {
            const columnProjects = filteredProjects.filter((p) => p.status === column.id)

            return (
              <div
                key={column.id}
                className="flex flex-col bg-secondary/30 rounded-lg p-3"
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, column.id)}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div className={`h-2 w-2 rounded-full ${column.color}`} />
                    <h3 className="font-semibold text-foreground">{column.title}</h3>
                    <Badge variant="secondary" className="text-xs">
                      {columnProjects.length}
                    </Badge>
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-auto">
                  {columnProjects.map((project) => {
                    const projectTasks = getProjectTasks(project.$id)

                    return (
                      <Card
                        key={project.$id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, project.$id)}
                        className={`cursor-grab active:cursor-grabbing transition-all hover:shadow-md border-border ${
                          draggedProject === project.$id ? "opacity-50 scale-95" : ""
                        } ${isOverdue(project.deadline) && project.status !== "done" ? "border-destructive/50" : ""}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <GripVertical className="h-4 w-4 text-muted-foreground/50" />
                              <span className="font-medium text-foreground text-sm">{project.name}</span>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem>Edit Project</DropdownMenuItem>
                                <DropdownMenuItem>View Details</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => handleDeleteProject(project.$id)}
                                >
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>

                          <p className="text-xs text-muted-foreground mb-3">{getClientName(project.clientId)}</p>

                          <div className="flex flex-wrap gap-1 mb-3">
                            {project.services?.map((service) => (
                              <Badge key={service} variant="secondary" className="text-[10px] px-1.5 py-0">
                                {service}
                              </Badge>
                            ))}
                          </div>

                          <div className="space-y-2 mb-3">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">Progress</span>
                              <span className="text-foreground">{project.progress || 0}%</span>
                            </div>
                            <Progress value={project.progress || 0} className="h-1.5" />
                          </div>

                          <div className="flex items-center gap-3 text-xs text-muted-foreground mb-3">
                            <div className="flex items-center gap-1">
                              <DollarSign className="h-3 w-3" />
                              <span>
                                ₹{((project.spent || 0) / 1000).toFixed(0)}k/₹{(project.budget / 1000).toFixed(0)}k
                              </span>
                            </div>
                            <div
                              className={`flex items-center gap-1 ${isOverdue(project.deadline) && project.status !== "done" ? "text-destructive" : ""}`}
                            >
                              <Calendar className="h-3 w-3" />
                              <span>{new Date(project.deadline).toLocaleDateString()}</span>
                            </div>
                          </div>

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
                                  <button
                                    key={task.$id}
                                    onClick={() => {
                                      setSelectedTask(task)
                                      setTaskModalOpen(true)
                                    }}
                                    className="w-full text-left flex items-center gap-2 p-1.5 rounded hover:bg-muted/50 transition-colors"
                                  >
                                    <div
                                      className={`h-1.5 w-1.5 rounded-full ${
                                        task.priority === "high"
                                          ? "bg-destructive"
                                          : task.priority === "medium"
                                            ? "bg-yellow-500"
                                            : "bg-muted-foreground"
                                      }`}
                                    />
                                    <span className="text-xs text-foreground truncate flex-1">{task.name}</span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50">
                            <span className="text-[10px] text-muted-foreground">
                              Updated {new Date(project.$updatedAt).toLocaleDateString()}
                            </span>
                            <span className="text-[10px] text-primary">{project.lastUpdatedBy || "System"}</span>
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
                      selectedTask.priority === "high"
                        ? "destructive"
                        : selectedTask.priority === "medium"
                          ? "default"
                          : "secondary"
                    }
                  >
                    {selectedTask.priority} priority
                  </Badge>
                  <Badge variant="outline">{selectedTask.status}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground">Due Date:</span>
                    <p className="font-medium">
                      {selectedTask.dueDate ? new Date(selectedTask.dueDate).toLocaleDateString() : "No due date"}
                    </p>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Time Logged:</span>
                    <p className="font-medium">{selectedTask.timeLogged || 0} hours</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
