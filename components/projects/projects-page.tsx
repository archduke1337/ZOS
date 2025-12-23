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
import { useTeam } from "@/hooks/use-data"
import { createProject, updateProjectStatus, updateProject, deleteProject } from "@/lib/appwrite/data-actions"
import type { Task, Project } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { createProjectSchema } from "@/lib/validations/project"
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
  Users,
  AlertCircle,
  Eye,
  Pencil,
} from "lucide-react"

type ProjectStatus = "todo" | "in-progress" | "review" | "done"

const AVAILABLE_SERVICES = [
  // Web Development
  "Web Development",
  "Website Design",
  "Landing Page",
  "E-commerce Website",
  "Web Application",
  "WordPress Development",
  "Shopify Development",
  "Webflow Development",
  "Custom CMS",
  "Website Redesign",
  "Website Maintenance",
  "Performance Optimization",
  "Web Security",

  // Frontend & UI/UX
  "UI/UX Design",
  "Frontend Development",
  "React Development",
  "Next.js Development",
  "Vue.js Development",
  "Angular Development",
  "Wireframing",
  "Prototyping",
  "User Research",
  "Usability Testing",

  // Backend & API
  "Backend Development",
  "Full Stack Development",
  "API Development",
  "Database Design",
  "Server Setup",
  "Cloud Architecture",
  "DevOps",
  "Microservices",

  // Mobile Development
  "Mobile App Development",
  "iOS Development",
  "Android Development",
  "React Native App",
  "Flutter App",
  "Cross-platform App",
  "App UI/UX Design",
  "App Maintenance",
  "App Store Optimization",

  // Video & Motion
  "Video Production",
  "Video Editing",
  "Motion Graphics",
  "Animation",
  "Explainer Videos",
  "Promotional Videos",
  "Social Media Videos",
  "YouTube Content",
  "Reels & Shorts",
  "Podcast Production",
  "Audio Editing",

  // Graphic Design
  "Graphic Design",
  "Logo Design",
  "Brand Identity",
  "Brand Guidelines",
  "Print Design",
  "Packaging Design",
  "Illustration",
  "Infographics",
  "Presentation Design",
  "Social Media Graphics",

  // Content & Copywriting
  "Content Writing",
  "Copywriting",
  "Blog Writing",
  "Technical Writing",
  "SEO Content",
  "Email Copywriting",
  "Script Writing",
  "Content Strategy",

  // Digital Marketing
  "Digital Marketing",
  "SEO",
  "SEM/PPC",
  "Google Ads",
  "Facebook Ads",
  "Instagram Marketing",
  "LinkedIn Marketing",
  "TikTok Marketing",
  "Social Media Management",
  "Email Marketing",
  "Marketing Automation",
  "Influencer Marketing",
  "Affiliate Marketing",
  "Content Marketing",
  "Marketing Strategy",
  "Analytics & Reporting",
  "Conversion Optimization",
  "A/B Testing",

  // Photography
  "Product Photography",
  "Commercial Photography",
  "Event Photography",
  "Portrait Photography",
  "Photo Editing",
  "Photo Retouching",

  // 3D & AR/VR
  "3D Modeling",
  "3D Animation",
  "AR Development",
  "VR Development",
  "Product Visualization",

  // Consulting & Strategy
  "Digital Strategy",
  "Business Consulting",
  "Technology Consulting",
  "UX Consulting",
  "Marketing Consulting",
  "Growth Strategy",
  "Competitive Analysis",
  "Market Research",

  // Other Services
  "Project Management",
  "Quality Assurance",
  "Training & Workshops",
  "Technical Support",
  "Maintenance & Support",
]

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
  const { team } = useTeam()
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
  const [selectedTeamMembers, setSelectedTeamMembers] = useState<string[]>([])
  const [selectedPriority, setSelectedPriority] = useState<"low" | "medium" | "high">("medium")
  const [projectDescription, setProjectDescription] = useState("")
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
    services: [] as string[],
    teamMemberIds: [] as string[],
    priority: "medium" as "low" | "medium" | "high",
    budget: 0,
    deadline: "",
  })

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
    // Build validation data object
    const validationData = {
      name: formData.get("name") as string,
      clientId: selectedClientId,
      budget: Number(formData.get("budget")),
      deadline: formData.get("deadline") as string,
      services: selectedServices,
    }

    // Validate using Zod
    const result = createProjectSchema.safeParse(validationData)

    if (!result.success) {
      const errorMessages = result.error.issues.map(issue => issue.message).join(", ")
      toast({
        title: "Validation Error",
        description: errorMessages,
        variant: "destructive",
      })
      return
    }

    // Add validated data to formData
    selectedServices.forEach((s) => formData.append("services", s))
    selectedTeamMembers.forEach((m) => formData.append("teamMemberIds", m))
    formData.set("clientId", selectedClientId)
    formData.set("priority", selectedPriority)
    formData.set("description", projectDescription)

    startTransition(async () => {
      try {
        await createProject(formData)
        await mutateProjects()
        setAddDialogOpen(false)
        setSelectedServices([])
        setSelectedClientId("")
        setSelectedTeamMembers([])
        setSelectedPriority("medium")
        setProjectDescription("")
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

  const handleViewProject = (project: Project) => {
    setViewingProject(project)
    setViewModalOpen(true)
  }

  const handleEditProject = (project: Project) => {
    setEditingProject(project)
    setEditFormState({
      name: project.name,
      description: project.description || "",
      clientId: project.clientId,
      services: project.services || [],
      teamMemberIds: project.teamMemberIds || [],
      priority: (project.priority as "low" | "medium" | "high") || "medium",
      budget: project.budget,
      deadline: project.deadline ? new Date(project.deadline).toISOString().split("T")[0] : "",
    })
    setEditModalOpen(true)
  }

  const handleSaveEdit = async () => {
    if (!editingProject) return

    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.set("name", editFormState.name)
        formData.set("description", editFormState.description)
        formData.set("priority", editFormState.priority)
        formData.set("deadline", editFormState.deadline)
        editFormState.services.forEach((s) => formData.append("services", s))
        editFormState.teamMemberIds.forEach((m) => formData.append("teamMemberIds", m))

        await updateProject(editingProject.$id, formData)
        await mutateProjects()
        setEditModalOpen(false)
        setEditingProject(null)
        toast({
          title: "Success",
          description: "Project updated successfully",
        })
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
          <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
            <form action={handleAddProject}>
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
                    placeholder="Project description"
                    value={projectDescription}
                    onChange={(e) => setProjectDescription(e.target.value)}
                    className="w-full px-3 py-2 border rounded-md text-sm resize-none"
                    rows={2}
                  />
                </div>

                <div className="grid gap-2">
                  <Label>Client *</Label>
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
                  <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 border rounded-md bg-muted/30">
                    {AVAILABLE_SERVICES.map((service) => (
                      <label key={service} className="flex items-center gap-2 flex-shrink-0">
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

                <div className="grid gap-2">
                  <Label>Team Members</Label>
                  <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border rounded-md bg-muted/30">
                    {team.length > 0 ? (
                      team.map((member) => (
                        <label key={member.$id} className="flex items-center gap-2 flex-shrink-0">
                          <Checkbox
                            checked={selectedTeamMembers.includes(member.$id)}
                            onCheckedChange={(checked) => {
                              setSelectedTeamMembers((prev) =>
                                checked ? [...prev, member.$id] : prev.filter((id) => id !== member.$id),
                              )
                            }}
                          />
                          <span className="text-sm">{member.name}</span>
                        </label>
                      ))
                    ) : (
                      <p className="text-xs text-muted-foreground">No team members available</p>
                    )}
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label>Priority</Label>
                  <div className="flex gap-2">
                    {["low", "medium", "high"].map((priority) => (
                      <label key={priority} className="flex items-center gap-2">
                        <Checkbox
                          checked={selectedPriority === priority}
                          onCheckedChange={() => setSelectedPriority(priority as "low" | "medium" | "high")}
                        />
                        <span className="text-sm capitalize">{priority}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="budget">Budget (₹) *</Label>
                    <Input id="budget" name="budget" type="number" placeholder="0" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="deadline">Deadline *</Label>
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
            {AVAILABLE_SERVICES.map((service) => (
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
                        className={`cursor-grab active:cursor-grabbing transition-all hover:shadow-md border-border ${draggedProject === project.$id ? "opacity-50 scale-95" : ""
                          } ${isOverdue(project.deadline) && project.status !== "done" ? "border-destructive/50" : ""}`}
                      >
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-1">
                                <GripVertical className="h-4 w-4 text-muted-foreground/50" />
                                <span className="font-medium text-foreground text-sm flex-1">{project.name}</span>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] ${project.priority === "high"
                                    ? "border-destructive text-destructive"
                                    : project.priority === "medium"
                                      ? "border-yellow-500 text-yellow-600"
                                      : "border-green-500 text-green-600"
                                    }`}
                                >
                                  {project.priority?.toUpperCase() || "MEDIUM"}
                                </Badge>
                              </div>
                            </div>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                  <MoreHorizontal className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => handleViewProject(project)}>
                                  <Eye className="h-4 w-4 mr-2" />
                                  View Details
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleEditProject(project)}>
                                  <Pencil className="h-4 w-4 mr-2" />
                                  Edit Project
                                </DropdownMenuItem>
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

                          <p className="text-xs text-muted-foreground mb-2">{getClientName(project.clientId)}</p>

                          {project.description && (
                            <p className="text-xs text-muted-foreground mb-2 line-clamp-2">{project.description}</p>
                          )}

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

                          {/* Budget Health */}
                          <div className="space-y-1 mb-3 p-2 bg-muted/40 rounded">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-muted-foreground">Budget</span>
                              <span className="text-foreground font-medium">
                                ₹{((project.spent || 0) / 1000).toFixed(0)}k / ₹{(project.budget / 1000).toFixed(0)}k
                              </span>
                            </div>
                            <Progress value={Math.min((((project.spent || 0) / project.budget) * 100) || 0, 100)} className="h-1.5" />
                            {project.spent && project.budget && (
                              <div className="flex items-center gap-1 text-[10px]">
                                {(project.spent / project.budget) > 0.9 ? (
                                  <>
                                    <AlertCircle className="h-3 w-3 text-destructive" />
                                    <span className="text-destructive">Over budget soon</span>
                                  </>
                                ) : (
                                  <span className="text-green-600">
                                    ₹{(project.budget - project.spent).toFixed(0)} remaining
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                            <Calendar className={`h-3 w-3 ${isOverdue(project.deadline) && project.status !== "done" ? "text-destructive" : ""}`} />
                            <span className={isOverdue(project.deadline) && project.status !== "done" ? "text-destructive" : ""}>
                              {new Date(project.deadline).toLocaleDateString()}
                            </span>
                          </div>

                          {/* Team Members */}
                          {project.teamMemberIds && project.teamMemberIds.length > 0 && (
                            <div className="mb-3 pb-2 border-b border-border">
                              <p className="text-[10px] text-muted-foreground mb-1 flex items-center gap-1">
                                <Users className="h-3 w-3" />
                                Team ({project.teamMemberIds.length})
                              </p>
                              <div className="flex flex-wrap gap-1">
                                {project.teamMemberIds.slice(0, 3).map((memberId) => {
                                  const member = team.find((m) => m.$id === memberId)
                                  return member ? (
                                    <Badge key={member.$id} variant="secondary" className="text-[9px] px-1.5 py-0">
                                      {member.name.split(" ")[0]}
                                    </Badge>
                                  ) : null
                                })}
                                {project.teamMemberIds.length > 3 && (
                                  <Badge variant="secondary" className="text-[9px] px-1.5 py-0">
                                    +{project.teamMemberIds.length - 3}
                                  </Badge>
                                )}
                              </div>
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
                                  <button
                                    key={task.$id}
                                    onClick={() => {
                                      setSelectedTask(task)
                                      setTaskModalOpen(true)
                                    }}
                                    className="w-full text-left flex items-center gap-2 p-1.5 rounded hover:bg-muted/50 transition-colors"
                                  >
                                    <div
                                      className={`h-1.5 w-1.5 rounded-full ${task.priority === "high"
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
                {/* Status and Priority */}
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      viewingProject.status === "done"
                        ? "default"
                        : viewingProject.status === "in-progress"
                          ? "secondary"
                          : "outline"
                    }
                    className={
                      viewingProject.status === "done"
                        ? "bg-green-500"
                        : viewingProject.status === "in-progress"
                          ? "bg-primary"
                          : ""
                    }
                  >
                    {viewingProject.status === "in-progress" ? "In Progress" : viewingProject.status?.charAt(0).toUpperCase() + viewingProject.status?.slice(1)}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={
                      viewingProject.priority === "high"
                        ? "border-destructive text-destructive"
                        : viewingProject.priority === "medium"
                          ? "border-yellow-500 text-yellow-600"
                          : "border-green-500 text-green-600"
                    }
                  >
                    {viewingProject.priority?.toUpperCase() || "MEDIUM"} Priority
                  </Badge>
                </div>

                {/* Description */}
                {viewingProject.description && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Description</Label>
                    <p className="mt-1">{viewingProject.description}</p>
                  </div>
                )}

                {/* Client */}
                <div>
                  <Label className="text-sm text-muted-foreground">Client</Label>
                  <p className="mt-1 font-medium">{getClientName(viewingProject.clientId)}</p>
                </div>

                {/* Services */}
                {viewingProject.services && viewingProject.services.length > 0 && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Services</Label>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {viewingProject.services.map((service) => (
                        <Badge key={service} variant="secondary">
                          {service}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Team Members */}
                {viewingProject.teamMemberIds && viewingProject.teamMemberIds.length > 0 && (
                  <div>
                    <Label className="text-sm text-muted-foreground">Team Members</Label>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {viewingProject.teamMemberIds.map((memberId) => {
                        const member = team.find((m) => m.$id === memberId)
                        return member ? (
                          <Badge key={member.$id} variant="outline">
                            {member.name}
                          </Badge>
                        ) : null
                      })}
                    </div>
                  </div>
                )}

                {/* Budget & Progress */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-sm text-muted-foreground">Budget</Label>
                    <p className="mt-1 font-medium flex items-center gap-1">
                      <DollarSign className="h-4 w-4" />
                      ₹{viewingProject.budget?.toLocaleString("en-IN")}
                    </p>
                    {viewingProject.spent && (
                      <p className="text-sm text-muted-foreground">
                        Spent: ₹{viewingProject.spent?.toLocaleString("en-IN")}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label className="text-sm text-muted-foreground">Progress</Label>
                    <div className="mt-1">
                      <div className="flex items-center gap-2">
                        <Progress value={viewingProject.progress || 0} className="flex-1" />
                        <span className="text-sm font-medium">{viewingProject.progress || 0}%</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Deadline */}
                <div>
                  <Label className="text-sm text-muted-foreground">Deadline</Label>
                  <p className={`mt-1 font-medium flex items-center gap-1 ${isOverdue(viewingProject.deadline) && viewingProject.status !== "done" ? "text-destructive" : ""}`}>
                    <Calendar className="h-4 w-4" />
                    {new Date(viewingProject.deadline).toLocaleDateString("en-IN", {
                      weekday: "long",
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                    {isOverdue(viewingProject.deadline) && viewingProject.status !== "done" && (
                      <Badge variant="destructive" className="ml-2">Overdue</Badge>
                    )}
                  </p>
                </div>

                {/* Dates */}
                <div className="grid grid-cols-2 gap-4 text-sm text-muted-foreground border-t pt-4">
                  <div>
                    <span>Created:</span>
                    <p className="font-medium text-foreground">
                      {new Date(viewingProject.$createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <div>
                    <span>Last Updated:</span>
                    <p className="font-medium text-foreground">
                      {new Date(viewingProject.$updatedAt).toLocaleDateString()}
                      {viewingProject.lastUpdatedBy && ` by ${viewingProject.lastUpdatedBy}`}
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
                  handleEditProject(viewingProject)
                }}>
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
                placeholder="Enter project name"
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-description">Description</Label>
              <textarea
                id="edit-description"
                value={editFormState.description}
                onChange={(e) => setEditFormState({ ...editFormState, description: e.target.value })}
                placeholder="Project description"
                className="w-full px-3 py-2 border rounded-md text-sm resize-none bg-transparent"
                rows={2}
              />
            </div>

            <div className="grid gap-2">
              <Label>Services</Label>
              <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-2 border rounded-md bg-muted/30">
                {AVAILABLE_SERVICES.map((service) => (
                  <label key={service} className="flex items-center gap-2 flex-shrink-0">
                    <Checkbox
                      checked={editFormState.services.includes(service)}
                      onCheckedChange={(checked) => {
                        setEditFormState((prev) => ({
                          ...prev,
                          services: checked
                            ? [...prev.services, service]
                            : prev.services.filter((s) => s !== service),
                        }))
                      }}
                    />
                    <span className="text-sm">{service}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Team Members</Label>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border rounded-md bg-muted/30">
                {team.length > 0 ? (
                  team.map((member) => (
                    <label key={member.$id} className="flex items-center gap-2 flex-shrink-0">
                      <Checkbox
                        checked={editFormState.teamMemberIds.includes(member.$id)}
                        onCheckedChange={(checked) => {
                          setEditFormState((prev) => ({
                            ...prev,
                            teamMemberIds: checked
                              ? [...prev.teamMemberIds, member.$id]
                              : prev.teamMemberIds.filter((id) => id !== member.$id),
                          }))
                        }}
                      />
                      <span className="text-sm">{member.name}</span>
                    </label>
                  ))
                ) : (
                  <p className="text-xs text-muted-foreground">No team members available</p>
                )}
              </div>
            </div>

            <div className="grid gap-2">
              <Label>Priority</Label>
              <div className="flex gap-4">
                {(["low", "medium", "high"] as const).map((priority) => (
                  <label key={priority} className="flex items-center gap-2">
                    <Checkbox
                      checked={editFormState.priority === priority}
                      onCheckedChange={() => setEditFormState({ ...editFormState, priority })}
                    />
                    <span className="text-sm capitalize">{priority}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="edit-deadline">Deadline</Label>
              <Input
                id="edit-deadline"
                type="date"
                value={editFormState.deadline}
                onChange={(e) => setEditFormState({ ...editFormState, deadline: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={isPending || !editFormState.name}
            >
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
    </div>
  )
}
