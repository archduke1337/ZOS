"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useServices } from "@/hooks/use-data"
import { createService, updateService, deleteService, getDeliverables, createDeliverable, deleteDeliverable } from "@/lib/appwrite/data-actions"
import type { Service, Deliverable } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/finance/money"
import { Plus, Briefcase, Trash2, MoreHorizontal, Pencil, Package, DollarSign, ChevronRight } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

interface ServiceForm {
  name: string
  description: string
  category: string
  defaultPrice: string
}

interface DeliverableForm {
  name: string
  description: string
  estimatedHours: string
}

const emptyServiceForm: ServiceForm = { name: "", description: "", category: "", defaultPrice: "" }
const emptyDeliverableForm: DeliverableForm = { name: "", description: "", estimatedHours: "" }

export function ServicesPage() {
  const { services, isLoading, mutate } = useServices()
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [form, setForm] = useState<ServiceForm>({ ...emptyServiceForm })
  const [isPending, startTransition] = useTransition()

  // Deliverables panel
  const [selectedService, setSelectedService] = useState<Service | null>(null)
  const [deliverables, setDeliverables] = useState<Deliverable[]>([])
  const [loadingDeliverables, setLoadingDeliverables] = useState(false)
  const [addDeliverableOpen, setAddDeliverableOpen] = useState(false)
  const [deliverableForm, setDeliverableForm] = useState<DeliverableForm>({ ...emptyDeliverableForm })

  const stats = useMemo(() => {
    const total = services.length
    const active = services.filter(s => s.isActive).length
    const avgPrice = services.length > 0 ? services.reduce((s, svc) => s + (svc.defaultPrice || 0), 0) / services.length : 0
    return { total, active, avgPrice }
  }, [services])

  async function loadDeliverables(service: Service) {
    setSelectedService(service)
    setLoadingDeliverables(true)
    try {
      const result = await getDeliverables(service.$id)
      setDeliverables(result)
    } catch {
      setDeliverables([])
    }
    setLoadingDeliverables(false)
  }

  function openEdit(s: Service) {
    setEditingService(s)
    setForm({
      name: s.name,
      description: s.description || "",
      category: s.category || "",
      defaultPrice: s.defaultPrice ? String(s.defaultPrice) : "",
    })
  }

  function handleCreate() {
    if (!form.name) {
      toast({ title: "Validation Error", description: "Name is required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createService({
          name: form.name,
          description: form.description || undefined,
          category: form.category || undefined,
          defaultPrice: form.defaultPrice ? Number(form.defaultPrice) : undefined,
        })
        toast({ title: "Service created", description: form.name })
        setCreateOpen(false)
        setForm({ ...emptyServiceForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to create service"), variant: "destructive" })
      }
    })
  }

  function handleUpdate() {
    if (!editingService || !form.name) return
    startTransition(async () => {
      try {
        await updateService(editingService.$id, {
          name: form.name,
          description: form.description || null,
          category: form.category || null,
          defaultPrice: form.defaultPrice ? Number(form.defaultPrice) : null,
        })
        toast({ title: "Service updated" })
        setEditingService(null)
        setForm({ ...emptyServiceForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update service"), variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    if (!confirmDelete("this service", "Its deliverables are removed too.")) return
    startTransition(async () => {
      try {
        await deleteService(id)
        toast({ title: "Deleted", description: "Service removed" })
        if (selectedService?.$id === id) { setSelectedService(null); setDeliverables([]) }
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete service"), variant: "destructive" })
      }
    })
  }

  function handleAddDeliverable() {
    if (!selectedService || !deliverableForm.name) {
      toast({ title: "Validation Error", description: "Name is required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createDeliverable({
          serviceId: selectedService.$id,
          name: deliverableForm.name,
          description: deliverableForm.description || undefined,
          estimatedHours: deliverableForm.estimatedHours ? Number(deliverableForm.estimatedHours) : undefined,
        })
        toast({ title: "Deliverable added" })
        setAddDeliverableOpen(false)
        setDeliverableForm({ ...emptyDeliverableForm })
        loadDeliverables(selectedService)
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to add deliverable"), variant: "destructive" })
      }
    })
  }

  function handleDeleteDeliverable(id: string) {
    if (!confirmDelete("this deliverable")) return
    startTransition(async () => {
      try {
        await deleteDeliverable(id)
        toast({ title: "Deleted", description: "Deliverable removed" })
        if (selectedService) loadDeliverables(selectedService)
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete deliverable"), variant: "destructive" })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Services" description="Service catalog and deliverables." />
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Add Service</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New Service</DialogTitle>
              <DialogDescription>Add a service to your catalog.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div><Label>Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
              <div><Label>Description</Label><Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div><Label>Category</Label><Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} placeholder="e.g. Design, Development" /></div>
                <div><Label>Default Price</Label><Input type="number" value={form.defaultPrice} onChange={e => setForm(f => ({ ...f, defaultPrice: e.target.value }))} /></div>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button onClick={handleCreate} disabled={isPending}>{isPending ? "Creating..." : "Create"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Briefcase className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total Services</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Package className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.active}</p><p className="text-sm text-muted-foreground">Active</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><DollarSign className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-bold">{formatCurrency(stats.avgPrice)}</p><p className="text-sm text-muted-foreground">Avg Price</p></div></div></CardContent></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Services List */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <TableSkeleton />
            ) : services.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">No services have been added.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead isRowHeader>Service</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Price</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {services.map(s => (
                    <TableRow key={s.$id} className={selectedService?.$id === s.$id ? "bg-muted" : ""}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" className="-mx-2 font-medium" onClick={() => loadDeliverables(s)} aria-label={`View deliverables for ${s.name}`}>{s.name}</Button>
                          {!s.isActive && <Badge variant="outline">Inactive</Badge>}
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{s.category || "—"}</Badge></TableCell>
                      <TableCell>{s.defaultPrice ? formatCurrency(s.defaultPrice) : "—"}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${s.name}`}><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEdit(s)}><Pencil className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                            <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(s.$id)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Deliverables Panel */}
        <Card>
          <CardContent className="pt-6">
            {!selectedService ? (
              <div className="py-12 text-center text-muted-foreground">
                <ChevronRight className="h-8 w-8 mx-auto mb-2 opacity-50" />
                Select a service to view its deliverables
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-lg">{selectedService.name}</h3>
                    <p className="text-sm text-muted-foreground">Deliverables</p>
                  </div>
                  <Dialog open={addDeliverableOpen} onOpenChange={setAddDeliverableOpen}>
                    <DialogTrigger asChild>
                      <Button size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Add Deliverable</DialogTitle>
                        <DialogDescription>Add a deliverable to {selectedService.name}.</DialogDescription>
                      </DialogHeader>
                      <div className="space-y-4">
                        <div><Label>Name *</Label><Input value={deliverableForm.name} onChange={e => setDeliverableForm(f => ({ ...f, name: e.target.value }))} /></div>
                        <div><Label>Description</Label><Input value={deliverableForm.description} onChange={e => setDeliverableForm(f => ({ ...f, description: e.target.value }))} /></div>
                        <div><Label>Estimated Hours</Label><Input type="number" value={deliverableForm.estimatedHours} onChange={e => setDeliverableForm(f => ({ ...f, estimatedHours: e.target.value }))} /></div>
                      </div>
                      <DialogFooter>
                        <Button variant="outline" onClick={() => setAddDeliverableOpen(false)}>Cancel</Button>
                        <Button onClick={handleAddDeliverable} disabled={isPending}>{isPending ? "Adding..." : "Add"}</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
                {loadingDeliverables ? (
                  <div className="py-8 text-center text-muted-foreground">Loading...</div>
                ) : deliverables.length === 0 ? (
                  <div className="py-8 text-center text-muted-foreground">No deliverables yet.</div>
                ) : (
                  <div className="space-y-2">
                    {deliverables.map(d => (
                      <div key={d.$id} className="flex items-center justify-between p-3 rounded-lg border">
                        <div>
                          <p className="font-medium">{d.name}</p>
                          <p className="text-sm text-muted-foreground">{d.description || "No description"}{d.estimatedHours ? ` · ${d.estimatedHours}h` : ""}</p>
                        </div>
                        <Button variant="ghost" size="icon" aria-label={`Delete deliverable ${d.name}`} onClick={() => handleDeleteDeliverable(d.$id)}>
                          <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editingService} onOpenChange={open => { if (!open) { setEditingService(null); setForm({ ...emptyServiceForm }) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Service</DialogTitle>
            <DialogDescription>Update service details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div><Label>Description</Label><Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Category</Label><Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} /></div>
              <div><Label>Default Price</Label><Input type="number" value={form.defaultPrice} onChange={e => setForm(f => ({ ...f, defaultPrice: e.target.value }))} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingService(null); setForm({ ...emptyServiceForm }) }}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
