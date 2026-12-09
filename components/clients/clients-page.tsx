"use client"

import { initials } from "@/lib/ui/names"
import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useEffect, useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { createWorkspaceInvite, listWorkspaceInvites, revokeWorkspaceInvite } from "@/lib/workspaces/invite-actions"
import { useAuth } from "@/components/auth/auth-provider"
import { isAdminRole } from "@/lib/auth/capabilities"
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
import { useClientsInfinite, useClientStats, useProjects } from "@/hooks/use-data"
import { createClient, deleteClient, updateClient } from "@/lib/appwrite/data-actions"
import type { Client } from "@/lib/appwrite/types"
import {
  Search,
  Plus,
  MoreHorizontal,
  Mail,
  Phone,
  Building2,
  FolderKanban,
  Loader2,
  Globe,
  MapPin,
} from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { clientSchema } from "@/lib/validations/client"
import { confirmDelete } from "@/lib/ui/confirm"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { clientStatusClasses } from "@/lib/ui/status"

export function ClientsPage() {
  const [searchQuery, setSearchQuery] = useState("")
  const [sortBy, setSortBy] = useState<"name" | "status">("name")
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc")

  const [debouncedSearch, setDebouncedSearch] = useState("")
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  const { clients, isLoading, mutate, loadMore, canLoadMore } = useClientsInfinite(debouncedSearch, sortBy, sortOrder)
  const { stats: clientStats, refresh: refreshStats } = useClientStats()
  const { projects } = useProjects()
  const { toast } = useToast()
  const { user } = useAuth()
  const canInvite = isAdminRole(user?.role)

  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [clientModalOpen, setClientModalOpen] = useState(false)
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [pendingInvites, setPendingInvites] = useState<{ id: string; email: string; expiresAt: string }[]>([])
  const [inviteClient, setInviteClient] = useState<Client | null>(null)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteResult, setInviteResult] = useState<{ link?: string; sentTo?: string; error?: string } | null>(null)
  const [invitePending, setInvitePending] = useState(false)

  useEffect(() => {
    if (!clientModalOpen || !selectedClient || !canInvite) return
    let cancelled = false
    listWorkspaceInvites()
      .then(all => { if (!cancelled) setPendingInvites(all.filter(i => i.kind === "client" && i.targetId === selectedClient.$id).map(({ id, email, expiresAt }) => ({ id, email, expiresAt }))) })
      .catch(() => { if (!cancelled) setPendingInvites([]) })
    return () => { cancelled = true }
  }, [clientModalOpen, selectedClient, canInvite])

  function revokePendingInvite(id: string) {
    startTransition(async () => {
      try {
        await revokeWorkspaceInvite(id)
        setPendingInvites(prev => prev.filter(i => i.id !== id))
        toast({ title: "Invitation revoked" })
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to revoke invitation"), variant: "destructive" })
      }
    })
  }

  function openInvite(client: Client) {
    setInviteClient(client)
    setInviteEmail(client.email || "")
    setInviteResult(null)
  }

  async function sendPortalInvite() {
    if (!inviteClient) return
    setInvitePending(true)
    setInviteResult(null)
    try {
      const created = await createWorkspaceInvite({ email: inviteEmail, kind: "client", targetId: inviteClient.$id })
      if ("error" in created) setInviteResult({ error: created.error })
      else setInviteResult({
        link: new URL(created.path, window.location.origin).href,
        sentTo: created.emailed ? inviteEmail : undefined,
        error: created.emailed ? undefined : created.emailError,
      })
    } catch (error) {
      setInviteResult({ error: actionErrorMessage(error, "Couldn't create the invitation. Check your access and try again.") })
    } finally {
      setInvitePending(false)
    }
  }

  // Search and sort run server-side (they key the infinite pages); the
  // loaded rows are already filtered and ordered.
  const filteredClients = clients
  const statsTotal = clientStats?.total ?? clients.length

  const getClientProjects = (clientId: string) => {
    return projects.filter((p) => p.client === clientId)
  }

  const handleAddClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const formData = new FormData(form)

    const data = {
      name: formData.get("name") as string,
      email: (formData.get("email") as string) || undefined,
      phone: (formData.get("phone") as string) || undefined,
      industry: (formData.get("industry") as string) || undefined,
      description: (formData.get("description") as string) || undefined,
      website: (formData.get("website") as string) || undefined,
      address: (formData.get("address") as string) || undefined,
      status: (formData.get("status") as string) || "active",
    }

    const result = clientSchema.safeParse(data)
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
        await createClient(data)
        await mutate(); refreshStats()
        setAddDialogOpen(false)
        form.reset()
        toast({ title: "Client added" })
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
    if (!confirmDelete("this client", "Its linked projects and invoices stay but lose their client.")) return
    startTransition(async () => {
      try {
        await deleteClient(id)
        await mutate(); refreshStats()
        toast({ title: "Client deleted" })
      } catch (error) {
        toast({
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to delete client",
          variant: "destructive",
        })
      }
    })
  }

  const handleEditClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingClient) return

    const form = e.currentTarget
    const formData = new FormData(form)
    const value = (key: string) => ((formData.get(key) as string) || "").trim()

    const data = {
      name: formData.get("name") as string,
      email: (formData.get("email") as string) || undefined,
      phone: (formData.get("phone") as string) || undefined,
      industry: (formData.get("industry") as string) || undefined,
      description: (formData.get("description") as string) || undefined,
      website: (formData.get("website") as string) || undefined,
      address: (formData.get("address") as string) || undefined,
      status: (formData.get("status") as string) || "active",
    }

    const result = clientSchema.safeParse(data)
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
        await updateClient(editingClient.$id, {
          name: data.name,
          // Empty optional fields must be cleared, not skipped.
          email: value("email") || null,
          phone: value("phone") || null,
          industry: value("industry") || null,
          description: value("description") || null,
          website: value("website") || null,
          address: value("address") || null,
          status: data.status,
        })
        await mutate(); refreshStats()
        setEditDialogOpen(false)
        setEditingClient(null)
        toast({ title: "Client updated" })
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
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
          <div>
            <PageHeading title="Clients" description="Client records, contacts, and engagements." />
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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Clients" description="Client records, contacts, and engagements." />
        </div>
        <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-2" />
              Add Client
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-[500px]">
            <form onSubmit={handleAddClient}>
              <DialogHeader>
                <DialogTitle>Add New Client</DialogTitle>
                <DialogDescription>Add a new client to your agency</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="name">Client Name</Label>
                  <Input id="name" name="name" placeholder="Enter client name" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="industry">Industry</Label>
                    <Input id="industry" name="industry" placeholder="e.g., Technology" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="status">Status</Label>
                    <Select name="status" defaultValue="active">
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="lead">Lead</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="description">Description</Label>
                  <Input id="description" name="description" placeholder="Brief description" />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" name="email" type="email" placeholder="contact@company.com" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input id="phone" name="phone" type="tel" placeholder="+1 555-0100" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="website">Website</Label>
                    <Input id="website" name="website" type="url" placeholder="https://example.com" />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="address">Address</Label>
                    <Input id="address" name="address" placeholder="City, Country" />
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
            <div className="text-2xl font-bold">{clientStats?.total ?? clients.length}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-green-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clientStats?.active ?? clients.filter(c => c.status === "active").length}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-purple-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Leads</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clientStats?.leads ?? clients.filter(c => c.status === "lead").length}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-orange-500">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {projects.filter(p => p.status === "active" || p.status === "on_hold").length}
            </div>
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
              Sort by: {sortBy === "name" ? "Name" : "Status"}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => { setSortBy("name"); setSortOrder("asc") }}>
              Name (A-Z)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setSortBy("name"); setSortOrder("desc") }}>
              Name (Z-A)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => { setSortBy("status"); setSortOrder("asc") }}>
              Status
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {clients.length === 0 ? (
        <Card className="p-12 text-center">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <Building2 className="h-6 w-6 text-primary" />
          </div>
          <h3 className="text-lg font-semibold mb-2">{statsTotal === 0 ? "No clients yet" : "No clients match your search"}</h3>
          <p className="text-muted-foreground mb-4">
            {statsTotal === 0 ? "Add your first client to start managing relationships." : "Try a different search term."}
          </p>
          {statsTotal === 0 && (
            <Button onClick={() => setAddDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Add Your First Client
            </Button>
          )}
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
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Projects</th>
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
                              {initials(client.name)}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <p className="font-medium text-foreground">{client.name}</p>
                            <p className="text-xs text-muted-foreground">{client.email || "No email"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4">
                        {client.industry ? (
                          <Badge variant="secondary" className="font-normal">{client.industry}</Badge>
                        ) : (
                          <span className="text-muted-foreground text-sm">—</span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <Badge variant="outline" className={clientStatusClasses(client.status)}>
                          {client.status}
                        </Badge>
                      </td>
                      <td className="py-4 px-4">
                        <span className="text-sm">{getClientProjects(client.$id).length}</span>
                      </td>
                      <td className="py-4 px-4 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label={`Actions for ${client.name}`} className="h-8 w-8">
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => { setSelectedClient(client); setClientModalOpen(true) }}>
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setEditingClient(client); setEditDialogOpen(true) }}>
                              Edit Client
                            </DropdownMenuItem>
                            {canInvite && (
                              <DropdownMenuItem onClick={() => openInvite(client)}>
                                Invite to portal
                              </DropdownMenuItem>
                            )}
                            {canInvite && (
                              <DropdownMenuItem className="text-destructive" onClick={() => handleDeleteClient(client.$id)}>
                                Delete
                              </DropdownMenuItem>
                            )}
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
                onClick={() => { setSelectedClient(client); setClientModalOpen(true) }}
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-primary/10 text-primary text-lg">
                          {initials(client.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium text-foreground">{client.name}</p>
                        {client.industry && (
                          <Badge variant="secondary" className="font-normal text-xs mt-1">{client.industry}</Badge>
                        )}
                      </div>
                    </div>
                    <Badge variant="outline" className={clientStatusClasses(client.status)}>{client.status}</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Mail className="h-4 w-4" />
                      <span className="truncate">{client.email || "No email"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Phone className="h-4 w-4" />
                      <span>{client.phone || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <FolderKanban className="h-4 w-4" />
                      <span>{getClientProjects(client.$id).length} projects</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {canLoadMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" onClick={loadMore}>
                Load more clients ({clients.length} loaded)
              </Button>
            </div>
          )}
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
                      {initials(selectedClient.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <DialogTitle className="text-xl">{selectedClient.name}</DialogTitle>
                    <DialogDescription className="flex items-center gap-2 mt-1">
                      {selectedClient.industry && (
                        <>
                          <Building2 className="h-4 w-4" />
                          {selectedClient.industry}
                        </>
                      )}
                      <Badge variant="outline" className={clientStatusClasses(selectedClient.status)}>
                        {selectedClient.status}
                      </Badge>
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="grid gap-6 py-4">
                {selectedClient.description && (
                  <div className="p-3 rounded-lg bg-secondary/30 border border-border">
                    <p className="text-sm text-muted-foreground mb-1">Description</p>
                    <p className="text-sm">{selectedClient.description}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <Mail className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Email</p>
                      <p className="text-sm font-medium">{selectedClient.email || "Not provided"}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                    <Phone className="h-4 w-4 text-primary" />
                    <div>
                      <p className="text-xs text-muted-foreground">Phone</p>
                      <p className="text-sm font-medium">{selectedClient.phone || "Not provided"}</p>
                    </div>
                  </div>
                  {selectedClient.website && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                      <Globe className="h-4 w-4 text-primary" />
                      <div>
                        <p className="text-xs text-muted-foreground">Website</p>
                        <p className="text-sm font-medium">{selectedClient.website}</p>
                      </div>
                    </div>
                  )}
                  {selectedClient.address && (
                    <div className="flex items-center gap-3 p-3 rounded-lg bg-secondary/50">
                      <MapPin className="h-4 w-4 text-primary" />
                      <div>
                        <p className="text-xs text-muted-foreground">Address</p>
                        <p className="text-sm font-medium">{selectedClient.address}</p>
                      </div>
                    </div>
                  )}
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
                            <p className="text-xs text-muted-foreground">{project.priority} priority</p>
                          </div>
                          <Badge
                            variant="outline"
                            className={
                              project.status === "completed"
                                ? "bg-neutral-500/10 text-neutral-500 border-neutral-500/20"
                                : project.status === "active"
                                  ? "bg-primary/10 text-primary border-primary/20"
                                  : "bg-muted text-muted-foreground"
                            }
                          >
                            {project.status.replace("_", " ")}
                          </Badge>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-4">No projects linked to this client</p>
                    )}
                  </div>
                </div>

                {canInvite && (
                  <div>
                    <Label className="flex items-center gap-2 mb-3">
                      <Mail className="h-4 w-4" />
                      Pending portal invitations ({pendingInvites.length})
                    </Label>
                    <div className="space-y-2">
                      {pendingInvites.length > 0 ? (
                        pendingInvites.map(invite => (
                          <div key={invite.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                            <div>
                              <p className="text-sm font-medium">{invite.email}</p>
                              <p className="text-xs text-muted-foreground">Expires {formatDate(invite.expiresAt)}</p>
                            </div>
                            <Button size="sm" variant="outline" disabled={isPending} onClick={() => revokePendingInvite(invite.id)}>Revoke</Button>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground text-center py-4">No pending invitations</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Client Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-[500px]">
          {editingClient && (
            <form onSubmit={handleEditClient}>
              <DialogHeader>
                <DialogTitle>Edit Client</DialogTitle>
                <DialogDescription>Update client information</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="edit-name">Client Name</Label>
                  <Input id="edit-name" name="name" defaultValue={editingClient.name} required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-industry">Industry</Label>
                    <Input id="edit-industry" name="industry" defaultValue={editingClient.industry || ""} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-status">Status</Label>
                    <Select name="status" defaultValue={editingClient.status}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="lead">Lead</SelectItem>
                        <SelectItem value="inactive">Inactive</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="edit-description">Description</Label>
                  <Input id="edit-description" name="description" defaultValue={editingClient.description || ""} />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-email">Email</Label>
                    <Input id="edit-email" name="email" type="email" defaultValue={editingClient.email || ""} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-phone">Phone</Label>
                    <Input id="edit-phone" name="phone" type="tel" defaultValue={editingClient.phone || ""} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-website">Website</Label>
                    <Input id="edit-website" name="website" type="url" defaultValue={editingClient.website || ""} />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-address">Address</Label>
                    <Input id="edit-address" name="address" defaultValue={editingClient.address || ""} />
                  </div>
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

      <Dialog open={!!inviteClient} onOpenChange={open => { if (!open) setInviteClient(null) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite to the client portal</DialogTitle>
            <DialogDescription>
              {inviteClient?.name} will see only their own projects, quotes and invoices. The link works once and expires in seven days.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Label htmlFor="portal-invite-email">Email</Label>
            <Input
              id="portal-invite-email"
              type="email"
              value={inviteEmail}
              onChange={event => setInviteEmail(event.target.value)}
              placeholder="contact@client.com"
              autoComplete="off"
            />
            {inviteResult?.error && <p role="alert" className="text-sm text-destructive">{inviteResult.error}</p>}
            {inviteResult?.sentTo && <p role="status" className="text-sm">Invitation emailed to {inviteResult.sentTo}.</p>}
            {inviteResult?.link && (
              <div className="space-y-1">
                <Label htmlFor="portal-invite-link">{inviteResult.sentTo ? "Invitation link" : "Not emailed — send this link yourself"}</Label>
                <Input id="portal-invite-link" readOnly value={inviteResult.link} onFocus={event => event.currentTarget.select()} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteClient(null)}>Close</Button>
            <Button onClick={sendPortalInvite} disabled={invitePending || !inviteEmail}>
              {invitePending ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
