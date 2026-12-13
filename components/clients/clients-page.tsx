"use client"

import { initials } from "@/lib/ui/names"
import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useEffect, useRef, useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Label } from "@/components/ui/label"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { createWorkspaceInvite, listWorkspaceInvites, revokeWorkspaceInvite } from "@/lib/workspaces/invite-actions"
import { ClientFormFields, readClientForm } from "./client-form-fields"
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
import { checkClientDuplicate, createClient, deleteClient, updateClient } from "@/lib/appwrite/data-actions"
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
import { confirmAction, confirmDelete } from "@/lib/ui/confirm"
import { actionErrorMessage } from "@/lib/ui/action-error"
import { clientStatusClasses, humanizeStatus } from "@/lib/ui/status"

export function ClientsPage() {
  const [searchQuery, setSearchQuery] = useState("")
  const [leadStageFilter, setLeadStageFilter] = useState<string>("all")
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
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [editingClient, setEditingClient] = useState<Client | null>(null)
  const [pendingInvites, setPendingInvites] = useState<{ id: string; email: string; expiresAt: string }[]>([])
  const [inviteClient, setInviteClient] = useState<Client | null>(null)
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteResult, setInviteResult] = useState<{ link?: string; sentTo?: string; error?: string } | null>(null)
  const [invitePending, setInvitePending] = useState(false)

  const [invitesError, setInvitesError] = useState("")
  const selectedClientId = selectedClient?.$id
  useEffect(() => {
    if (!selectedClientId || !canInvite) return
    let cancelled = false
    listWorkspaceInvites()
      .then(all => {
        if (!cancelled) {
          setInvitesError("")
          setPendingInvites(all.filter(i => i.kind === "client" && i.targetId === selectedClientId).map(({ id, email, expiresAt }) => ({ id, email, expiresAt })))
        }
      })
      .catch(error => {
        if (!cancelled) {
          setPendingInvites([])
          setInvitesError(actionErrorMessage(error, "Couldn't load pending invitations."))
        }
      })
    return () => { cancelled = true }
  }, [selectedClientId, canInvite])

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

  // ?client= deep link: open the detail dialog once the linked client is in
  // the loaded pages; retries as more pages load, cleans the param on open.
  const clientDeepLinkHandledRef = useRef(false)
  useEffect(() => {
    if (clientDeepLinkHandledRef.current) return
    const clientId = new URLSearchParams(window.location.search).get("client")
    if (!clientId || isLoading) return
    const found = clients.find(client => client.$id === clientId)
    if (!found) return
    let cancelled = false
    void (async () => {
      await Promise.resolve()
      if (cancelled || clientDeepLinkHandledRef.current) return
      clientDeepLinkHandledRef.current = true
      setSelectedClient(found)
      const params = new URLSearchParams(window.location.search)
      params.delete("client")
      const qs = params.toString()
      window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname)
    })()
    return () => { cancelled = true }
  }, [clients, isLoading])

  const leadStageOptions = [
    { value: "all", label: "All" },
    { value: "new", label: "New" },
    { value: "contacted", label: "Contacted" },
    { value: "proposal", label: "Proposal" },
    { value: "negotiation", label: "Negotiation" },
    { value: "won", label: "Won" },
    { value: "lost", label: "Lost" },
  ]

  // Search and sort run server-side (they key the infinite pages); the
  // loaded rows are already filtered and ordered. The lead-stage chips
  // filter client-side over the loaded rows only.
  const filteredClients = leadStageFilter === "all"
    ? clients
    : clients.filter(client => client.leadStage === leadStageFilter)
  const statsTotal = clientStats?.total ?? clients.length

  const getClientProjects = (clientId: string) => {
    return projects.filter((p) => p.client === clientId)
  }

  const handleAddClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = e.currentTarget
    const formData = new FormData(form)

    const data = readClientForm(formData)

    const result = clientSchema.safeParse(data)
    if (!result.success) {
      toast({
        title: "Validation Error",
        description: result.error.issues.map(i => i.message).join(", "),
        variant: "destructive",
      })
      return
    }

    // Duplicate guard: same email/phone already belongs to a client — creating
    // another record splits portal access and revenue. Advice only, confirm to proceed.
    try {
      const dupe = await checkClientDuplicate({ email: result.data.email, phone: result.data.phone })
      if (dupe && !(await confirmAction(`A client named "${dupe.name}" already exists with this email or phone. Create another client anyway?`))) return
    } catch {
      // The check is best-effort advice; creation itself still validates server-side.
    }

    startTransition(async () => {
      try {
        await createClient(data)
      } catch (error) {
        toast({
          title: "Error",
          description: actionErrorMessage(error, "Failed to add client"),
          variant: "destructive",
        })
        return
      }
      setAddDialogOpen(false)
      form.reset()
      toast({ title: "Client added" })
      void mutate(); refreshStats()
    })
  }

  const handleDeleteClient = async (id: string) => {
    startTransition(async () => {
      if (!(await confirmDelete("this client", "Its linked projects and invoices stay but lose their client."))) return
      try {
        await deleteClient(id)
      } catch (error) {
        toast({
          title: "Error",
          description: actionErrorMessage(error, "Failed to delete client"),
          variant: "destructive",
        })
        return
      }
      toast({ title: "Client deleted" })
      void mutate(); refreshStats()
    })
  }

  const handleEditClient = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!editingClient) return

    const form = e.currentTarget
    const formData = new FormData(form)
    const data = readClientForm(formData)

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
          email: data.email ?? null,
          phone: data.phone ?? null,
          industry: data.industry ?? null,
          description: data.description ?? null,
          website: data.website ?? null,
          address: data.address ?? null,
          status: data.status,
          leadStage: data.leadStage ?? null,
        })
      } catch (error) {
        toast({
          title: "Error",
          description: actionErrorMessage(error, "Failed to update client"),
          variant: "destructive",
        })
        return
      }
      setEditingClient(null)
      toast({ title: "Client updated" })
      void mutate(); refreshStats()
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
            <Button>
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
                <ClientFormFields idPrefix="add" />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isPending}>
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
        <Card className="border-l-4 border-l-chart-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Clients</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{clientStats?.total ?? clients.length}</div>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-success">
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

      {/* Lead-stage chips filter the loaded rows client-side (the list is
          paginated server-side, so this applies to loaded clients only). */}
      <div className="flex flex-wrap items-center gap-2">
        {leadStageOptions.map(option => (
          <Button
            key={option.value}
            type="button"
            size="sm"
            aria-pressed={leadStageFilter === option.value}
            variant={leadStageFilter === option.value ? "default" : "outline"}
            onClick={() => setLeadStageFilter(option.value)}
          >
            {option.label}
          </Button>
        ))}
        <span className="text-xs text-muted-foreground">Lead stage filter applies to loaded clients</span>
      </div>

      {clients.length > 0 && leadStageFilter !== "all" && filteredClients.length === 0 ? (
        <Card className="p-12 text-center">
          <h3 className="text-lg font-semibold mb-2">No loaded clients in this stage</h3>
          <p className="text-muted-foreground mb-4">
            The stage filter only applies to clients already loaded on this page. Load more clients or clear the filter.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button type="button" variant="outline" onClick={() => setLeadStageFilter("all")}>Show all stages</Button>
            {canLoadMore && (
              <Button type="button" onClick={() => loadMore()}>Load more clients</Button>
            )}
          </div>
        </Card>
      ) : clients.length === 0 ? (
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
              <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] overflow-x-auto">
                <thead className="sticky top-0 z-10 bg-card">
                  <tr className="border-b border-border bg-muted-bg/30">
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Client</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Industry</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-4 px-4 text-sm font-medium text-muted-foreground">Projects</th>
                    <th className="text-right py-4 px-4 text-sm font-medium text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client.$id} className="border-b border-border/50 transition-colors hover:bg-muted-bg/30 focus-within:bg-muted-bg/30">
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
                            <DropdownMenuItem onClick={() => setSelectedClient(client)}>
                              View Details
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setEditingClient(client)}>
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
              </div>
            </CardContent>
          </Card>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredClients.map((client) => (
              <Card
                key={client.$id}
                tabIndex={0}
                className="cursor-pointer transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => setSelectedClient(client)}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    setSelectedClient(client)
                  }
                }}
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
      <Dialog open={!!selectedClient} onOpenChange={open => { if (!open) setSelectedClient(null) }}>
        <DialogContent className="sm:max-w-[700px]">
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

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                        <div key={project.$id} className="flex items-center justify-between p-3 rounded-lg bg-muted-bg/50">
                          <div>
                            <p className="font-medium text-sm">{project.name}</p>
                            <p className="text-xs text-muted-foreground">{project.priority} priority</p>
                          </div>
                          <Badge
                            variant="outline"
                            className={
                              project.status === "completed"
                                ? "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20"
                                : project.status === "active"
                                  ? "bg-primary/10 text-primary border-primary/20"
                                  : "bg-muted-bg text-muted-foreground"
                            }
                          >
                            {humanizeStatus(project.status)}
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
                          <div key={invite.id} className="flex items-center justify-between p-3 rounded-lg bg-muted-bg/50">
                            <div>
                              <p className="text-sm font-medium">{invite.email}</p>
                              <p className="text-xs text-muted-foreground">Expires {formatDate(invite.expiresAt)}</p>
                            </div>
                            <Button size="sm" variant="outline" disabled={isPending} onClick={() => revokePendingInvite(invite.id)}>Revoke</Button>
                          </div>
                        ))
                      ) : (
                        <p className="text-sm text-muted-foreground text-center py-4">{invitesError || "No pending invitations"}</p>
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
      <Dialog open={!!editingClient} onOpenChange={open => { if (!open) setEditingClient(null) }}>
        <DialogContent className="sm:max-w-[500px]">
          {editingClient && (
            <form onSubmit={handleEditClient}>
              <DialogHeader>
                <DialogTitle>Edit Client</DialogTitle>
                <DialogDescription>Update client information</DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <ClientFormFields idPrefix="edit" client={editingClient} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setEditingClient(null)} disabled={isPending}>
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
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
