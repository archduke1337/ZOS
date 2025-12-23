"use client"

import { useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Progress } from "@/components/ui/progress"
import { Label } from "@/components/ui/label"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useClients, useProjects } from "@/hooks/use-data"
import { createClient, deleteClient, updateClient } from "@/lib/appwrite/data-actions"
import type { Client } from "@/lib/appwrite/types"
import {
  Search,
  Plus,
  MoreHorizontal,
  Mail,
  Phone,
  Building2,
  DollarSign,
  Star,
  FolderKanban,
  TrendingUp,
  TrendingDown,
  Loader2,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { clientSchema } from "@/lib/validations/client"

export function ClientsPage() {
  const { clients, isLoading, mutate } = useClients()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [searchQuery, setSearchQuery] = useState("")
  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [clientModalOpen, setClientModalOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [sortBy, setSortBy] = useState<"name" | "totalSpend" | "lastContact">("name")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc")
  const [isPending, startTransition] = useTransition()
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)

  const filteredClients = clients
    .filter(
      (client) =>
        client.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        client.industry.toLowerCase().includes(searchQuery.toLowerCase()),
    )
    .sort((a, b) => {
      let comparison = 0
      if (sortBy === "name") {
        comparison = a.name.localeCompare(b.name)
      } else if (sortBy === "totalSpend") {
        comparison = (a.totalSpend || 0) - (b.totalSpend || 0)
      } else if (sortBy === "lastContact") {
        comparison = new Date(a.lastContact || 0).getTime() - new Date(b.lastContact || 0).getTime()
      }
      return sortOrder === "asc" ? comparison : -comparison
    })

  const getClientProjects = (clientId: string) => {
    return projects.filter((p) => p.clientId === clientId)
  }

  const getSatisfactionColor = (score: number) => {
    if (score >= 90) return "text-green-500"
    if (score >= 70) return "text-yellow-500"
    return "text-destructive"
  }

  const getSatisfactionBg = (score: number) => {
    if (score >= 90) return "bg-green-500"
    if (score >= 70) return "bg-yellow-500"
    return "bg-destructive"
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(
      amount,
    )
  }

  const formatDate = (date: string | undefined) => {
    if (!date) return "Never"
    const d = new Date(date)
    const now = new Date()
    const diff = Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24))
    if (diff === 0) return "Today"
    if (diff === 1) return "Yesterday"
    if (diff < 7) return `${diff} days ago`
    return d.toLocaleDateString()
  }

  const handleAddClient = async (formData: FormData) => {
    // Build validation data object
    const validationData = {
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      phone: formData.get("phone") as string || undefined,
      industry: formData.get("industry") as string,
    }

    // Validate using Zod
    const result = clientSchema.safeParse(validationData)

    if (!result.success) {
      const errorMessages = result.error.issues.map(issue => issue.message).join(", ")
      toast({
        title: "Validation Error",
        description: errorMessages,
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      try {
        await createClient(formData)
        await mutate()
        setAddDialogOpen(false)
        toast({
          title: "Success",
          description: "Client added successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to add client",
          variant: "destructive",
        })
      }
    })
  }

  const handleDeleteClient = async (id: string) => {
    startTransition(async () => {
      try {
        await deleteClient(id)
        await mutate()
        toast({
          title: "Success",
          description: "Client deleted successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete client",
          variant: "destructive",
        })
      }
    })
  }

  const handleEditClient = async (formData: FormData) => {
    if (!editingClient) return

    // Build validation data object
    const validationData = {
      name: formData.get("name") as string,
      email: formData.get("email") as string,
      phone: formData.get("phone") as string || undefined,
      industry: formData.get("industry") as string,
    }

    // Validate using Zod
    const result = clientSchema.safeParse(validationData)

    if (!result.success) {
      const errorMessages = result.error.issues.map(issue => issue.message).join(", ")
      toast({
        title: "Validation Error",
        description: errorMessages,
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      try {
        // Create a new FormData object with all fields
        const data = new FormData()
        data.set("name", formData.get("name") as string)
        data.set("industry", formData.get("industry") as string)
        data.set("description", formData.get("description") as string)
        data.set("email", formData.get("email") as string)
        data.set("phone", formData.get("phone") as string)
        data.set("satisfaction", formData.get("satisfaction") as string)

        // Call updateClient with the client ID and form data
        await updateClient(editingClient.$id, data)
        await mutate()
        setEditDialogOpen(false)
        setEditingClient(null)
        toast({
          title: "Success",
          description: "Client updated successfully",
        })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update client",
          variant: "destructive",
        })
      }
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Clients</h1>
            <p className="text-muted-foreground">Manage your client relationships</p>
          </div>
        </div>
        <Card>
          <CardContent className="p-6">
            <TableSkeleton rows={6} />
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Clients</h1>
          <p className="text-muted-foreground">Manage your client relationships</p>
        </div>
        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              Add Client
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <form action={handleAddClient}>
              <DialogHeader>
                <DialogTitle>Add New Client</DialogTitle>
                <DialogDescription>Add a new client to your CRM</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Client Name</Label>
                  <Input id="name" name="name" placeholder="Enter client name" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="industry">Industry</Label>
                  <Input id="industry" name="industry" placeholder="e.g., Technology, Healthcare" required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <Input id="description" name="description" placeholder="Brief description of the client" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" placeholder="contact@company.com" required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input id="phone" name="phone" type="tel" placeholder="+1 555-0100" />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    "Add Client"
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats Dashboard */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="border-l-4 border-l-blue-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Clients</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredClients.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Active relationships</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Revenue</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {formatCurrency(filteredClients.reduce((sum, c) => sum + (c.totalSpend || 0), 0))}
            </div>
            <p className="text-xs text-muted-foreground mt-1">All-time spending</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg Satisfaction</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {filteredClients.length > 0
                ? Math.round(filteredClients.reduce((sum, c) => sum + (c.satisfaction || 0), 0) / filteredClients.length)
                : 0}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">Customer satisfaction</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-orange-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {projects.filter(p => filteredClients.some(c => c.$id === p.clientId) && p.status !== 'done').length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">In progress</p>
          </CardContent>
        </Card>
      </div>

      {/* Search and Sort */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search clients..."
            className="pl-9"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="gap-2 bg-transparent">
              Sort by: {sortBy === "name" ? "Name" : sortBy === "totalSpend" ? "Spend" : "Last Contact"}
              {sortOrder === "asc" ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem
              onClick={() => {
                setSortBy("name")
                setSortOrder("asc")
              }}
            >
              Name (A-Z)
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setSortBy("name")
                setSortOrder("desc")
              }}
            >
              Name (Z-A)
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setSortBy("totalSpend")
                setSortOrder("desc")
              }}
            >
              Highest Spend
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setSortBy("totalSpend")
                setSortOrder("asc")
              }}
            >
              Lowest Spend
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setSortBy("lastContact")
                setSortOrder("desc")
              }}
            >
              Most Recent Contact
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {clients.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Building2 className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">No clients yet</h3>
          <p className="text-muted-foreground mb-4">Add your first client to start managing relationships.</p>
          <Button onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Add Your First Client
          </Button>
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden md:block">
            <CardContent className="p-0">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Client</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Industry</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Total Spend</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Last Contact</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Satisfaction</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Updated By</th>
                    <th className="text-right py-4 px-4 text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client.$id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-9 w-9">
                            <AvatarFallback className="bg-primary/10 text-primary text-sm">
                              {client.name
                                .split(" ")
                                .map((n) => n[0])
                                .join("")
                                .slice(0, 2)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-foreground">{client.name}</p>
                            <p className="text-xs text-muted-foreground">{client.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <Badge variant="secondary" className="font-normal">
                          {client.industry}
                        </Badge>
                      </td>
                      <td className="py-4 px-4">
                        <span className="font-medium text-foreground">{formatCurrency(client.totalSpend || 0)}</span>
                      </td>
                      <td className="py-4 px-4">
                        <span className="text-muted-foreground">{formatDate(client.lastContact)}</span>
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-2">
                          <Progress
                            value={client.satisfaction || 0}
                            className={`h-2 w-16 [&>div]:${getSatisfactionBg(client.satisfaction || 0)}`}
                          />
                          <span className={`text-sm font-medium ${getSatisfactionColor(client.satisfaction || 0)}`}>
                            {client.satisfaction || 0}%
                          </span>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        <span className="text-sm text-primary">{client.lastUpdatedBy || "System"}</span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onClick={() => {
                                setSelectedClient(client)
                                setClientModalOpen(true)
                              }}
                            >
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingClient(client)
                                setEditDialogOpen(true)
                              }}
                            >
                              Edit Client
                            </DropdownMenuItem>
                            <DropdownMenuItem>Send Email</DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive"
                              onClick={() => handleDeleteClient(client.$id)}
                            >
                              Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredClients.map((client) => (
              <Card
                key={client.$id}
                className="cursor-pointer hover:border-primary/50 transition-colors"
                onClick={() => {
                  setSelectedClient(client)
                  setClientModalOpen(true)
                }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-primary/10 text-primary text-lg">
                          {client.name
                            .split(" ")
                            .map((n) => n[0])
                            .join("")
                            .slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-foreground">{client.name}</p>
                        <Badge variant="secondary" className="font-normal text-xs mt-1">
                          {client.industry}
                        </Badge>
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <Star className={`h-4 w-4 ${getSatisfactionColor(client.satisfaction || 0)}`} />
                      <span className={`text-sm font-medium ${getSatisfactionColor(client.satisfaction || 0)}`}>
                        {client.satisfaction || 0}%
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-4 w-4" />
                      <span>{client.email}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="h-4 w-4" />
                      <span>{client.phone || "Not provided"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <DollarSign className="h-4 w-4" />
                      <span>{formatCurrency(client.totalSpend || 0)}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Star className="h-4 w-4" />
                      <div className="flex items-center gap-2">
                        <Progress
                          value={client.satisfaction || 0}
                          className={`h-2 w-16 [&>div]:${getSatisfactionBg(client.satisfaction || 0)}`}
                        />
                        <span className={`text-sm font-medium ${getSatisfactionColor(client.satisfaction || 0)}`}>
                          {client.satisfaction || 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-border/50 flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Last updated by</span>
                    <span className="text-primary">{client.lastUpdatedBy || "System"}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      {/* Client Detail Modal */}
      <Dialog open={clientModalOpen} onOpenChange={setClientModalOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          {selectedClient && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-4">
                  <Avatar className="h-14 w-14">
                    <AvatarFallback className="bg-primary/10 text-primary text-lg">
                      {selectedClient.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <DialogTitle className="text-xl">{selectedClient.name}</DialogTitle>
                    <DialogDescription className="flex items-center gap-2 mt-1">
                      <Building2 className="h-4 w-4" />
                      {selectedClient.industry}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="grid gap-6 py-4">
                {/* Description */}
                {selectedClient.description && (
                  <div className="p-3 rounded-lg bg-secondary/30 border border-border">
                    <p className="text-sm text-muted-foreground mb-1">Description</p>
                    <p className="text-sm">{selectedClient.description}</p>
                  </div>
                )}

                {/* Contact Info */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <Mail className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Email</p>
                      <p className="text-sm font-medium">{selectedClient.email}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <Phone className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Phone</p>
                      <p className="text-sm font-medium">{selectedClient.phone || "Not provided"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <DollarSign className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Total Spend</p>
                      <p className="text-sm font-medium">{formatCurrency(selectedClient.totalSpend || 0)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <Star className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Satisfaction</p>
                      <div className="flex items-center gap-2">
                        <Progress
                          value={selectedClient.satisfaction || 0}
                          className={`h-2 w-16 [&>div]:${getSatisfactionBg(selectedClient.satisfaction || 0)}`}
                        />
                        <span
                          className={`text-sm font-medium ${getSatisfactionColor(selectedClient.satisfaction || 0)}`}
                        >
                          {selectedClient.satisfaction || 0}%
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Linked Projects */}
                <div>
                  <Label className="flex items-center gap-2 mb-3">
                    <FolderKanban className="h-4 w-4" />
                    Linked Projects ({getClientProjects(selectedClient.$id).length})
                  </Label>
                  <div className="space-y-2">
                    {getClientProjects(selectedClient.$id).length > 0 ? (
                      getClientProjects(selectedClient.$id).map((project) => (
                        <div key={project.$id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div>
                            <p className="font-medium text-sm">{project.name}</p>
                            <p className="text-xs text-muted-foreground">{project.services?.join(", ")}</p>
                          </div>
                          <div className="flex items-center gap-3">
                            <Progress value={project.progress || 0} className="h-2 w-16" />
                            <Badge
                              variant="outline"
                              className={
                                project.status === "done"
                                  ? "bg-green-500/10 text-green-500 border-green-500/20"
                                  : project.status === "in-progress"
                                    ? "bg-primary/10 text-primary border-primary/20"
                                    : "bg-muted text-muted-foreground"
                              }
                            >
                              {project.status.replace("-", " ")}
                            </Badge>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">
                        No projects linked to this client
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Client Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          {editingClient && (
            <form action={handleEditClient}>
              <DialogHeader>
                <DialogTitle>Edit Client</DialogTitle>
                <DialogDescription>Update client information</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="edit-name">Client Name</Label>
                  <Input id="edit-name" name="name" placeholder="Enter client name" defaultValue={editingClient.name} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-industry">Industry</Label>
                  <Input id="edit-industry" name="industry" placeholder="e.g., Technology, Healthcare" defaultValue={editingClient.industry} required />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-description">Description</Label>
                  <Input id="edit-description" name="description" placeholder="Brief description of the client" defaultValue={editingClient.description || ""} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-email">Email</Label>
                    <Input id="edit-email" name="email" type="email" placeholder="contact@company.com" defaultValue={editingClient.email} required />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-phone">Phone</Label>
                    <Input id="edit-phone" name="phone" type="tel" placeholder="+1 555-0100" defaultValue={editingClient.phone || ""} />
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-satisfaction">Satisfaction Score (%)</Label>
                  <Input id="edit-satisfaction" name="satisfaction" type="number" min="0" max="100" placeholder="0-100" defaultValue={editingClient.satisfaction || 0} />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditDialogOpen(false)} disabled={isPending}>
                  Cancel
                </Button>
                <Button type="submit" className="bg-primary hover:bg-primary/90" disabled={isPending}>
                  {isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update Client"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
