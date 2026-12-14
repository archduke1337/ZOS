"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo, type FormEvent } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { DialogTrigger } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { ServiceFormFields, emptyServiceForm, type ServiceFormData } from "./service-form-fields"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useDeliverables, useServices } from "@/hooks/use-data"
import { StatCard } from "@/components/ui/stat-card"
import { createService, updateService, deleteService, createDeliverable, deleteDeliverable, updateDeliverable } from "@/lib/appwrite/data-actions"
import type { Deliverable, Service } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/finance/money"
import { Plus, Briefcase, Pencil, Trash2, Package, DollarSign, ChevronRight } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

interface DeliverableForm {
  name: string
  description: string
  estimatedHours: string
}

const emptyDeliverableForm: DeliverableForm = { name: "", description: "", estimatedHours: "" }

export function ServicesPage() {
  const { services, isLoading, mutate } = useServices()
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingService, setEditingService] = useState<Service | null>(null)
  const [form, setForm] = useState<ServiceFormData>({ ...emptyServiceForm })
  const [isPending, startTransition] = useTransition()

  // Deliverables panel
  const [selectedService, setSelectedService] = useState<Service | null>(null)
  const { deliverables, isLoading: loadingDeliverables, mutate: mutateDeliverables } = useDeliverables(selectedService?.$id)
  const [addDeliverableOpen, setAddDeliverableOpen] = useState(false)
  const [editingDeliverable, setEditingDeliverable] = useState<Deliverable | null>(null)
  const [deliverableForm, setDeliverableForm] = useState<DeliverableForm>({ ...emptyDeliverableForm })

  const stats = useMemo(() => {
    const total = services.length
    const active = services.filter(s => s.isActive).length
    const avgPrice = services.length > 0 ? services.reduce((s, svc) => s + (svc.defaultPrice || 0), 0) / services.length : 0
    return { total, active, avgPrice }
  }, [services])

  function openEdit(s: Service) {
    setEditingService(s)
    setForm({
      name: s.name,
      description: s.description || "",
      category: s.category || "",
      defaultPrice: s.defaultPrice ? String(s.defaultPrice) : "",
    })
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.name.trim()) {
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

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editingService || !form.name.trim()) return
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
    startTransition(async () => {
      if (!(await confirmDelete("this service", "Its deliverables are removed too."))) return
      try {
        await deleteService(id)
        toast({ title: "Deleted", description: "Service removed" })
        if (selectedService?.$id === id) setSelectedService(null)
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete service"), variant: "destructive" })
      }
    })
  }

  function handleAddDeliverable(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedService || !deliverableForm.name.trim()) {
      toast({ title: "Validation Error", description: "Name is required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        if (editingDeliverable) {
          await updateDeliverable(editingDeliverable.$id, {
            name: deliverableForm.name,
            description: deliverableForm.description || null,
            estimatedHours: deliverableForm.estimatedHours ? Number(deliverableForm.estimatedHours) : null,
          })
          toast({ title: "Deliverable updated" })
        } else {
          await createDeliverable({
            serviceId: selectedService.$id,
            name: deliverableForm.name,
            description: deliverableForm.description || undefined,
            estimatedHours: deliverableForm.estimatedHours ? Number(deliverableForm.estimatedHours) : undefined,
          })
          toast({ title: "Deliverable added" })
        }
        setAddDeliverableOpen(false)
        setEditingDeliverable(null)
        setDeliverableForm({ ...emptyDeliverableForm })
        mutateDeliverables()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to add deliverable"), variant: "destructive" })
      }
    })
  }

  function handleDeleteDeliverable(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this deliverable"))) return
      try {
        await deleteDeliverable(id)
        toast({ title: "Deleted", description: "Deliverable removed" })
        if (selectedService) mutateDeliverables()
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
        <FormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          title="New Service"
          description="Add a service to your catalog."
          pending={isPending}
          submitLabel="Create"
          pendingLabel="Creating..."
          onSubmit={handleCreate}
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Add Service</Button></DialogTrigger>}
        >
          <div className="space-y-4">
            <ServiceFormFields idPrefix="create" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
          </div>
        </FormDialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard icon={Briefcase} label="Total Services" value={stats.total} iconClassName="h-5 w-5 text-muted-foreground" />
        <StatCard icon={Package} label="Active" value={stats.active} iconClassName="h-5 w-5 text-muted-foreground" />
        <StatCard icon={DollarSign} label="Avg Price" value={formatCurrency(stats.avgPrice)} />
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
                    <TableRow key={s.$id} className={selectedService?.$id === s.$id ? "bg-muted-bg" : ""}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button variant="ghost" size="sm" className="-mx-2 font-medium" onClick={() => setSelectedService(s)} aria-label={`View deliverables for ${s.name}`}>{s.name}</Button>
                          {!s.isActive && <Badge variant="outline">Inactive</Badge>}
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="secondary">{s.category || "—"}</Badge></TableCell>
                      <TableCell>{s.defaultPrice ? formatCurrency(s.defaultPrice) : "—"}</TableCell>
                      <TableCell>
                        <RowActionsMenu label={`Actions for ${s.name}`} onEdit={() => openEdit(s)} onDelete={() => handleDelete(s.$id)} />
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
                  <FormDialog
                    open={addDeliverableOpen || editingDeliverable !== null}
                    onOpenChange={open => { if (!open) { setAddDeliverableOpen(false); setEditingDeliverable(null); setDeliverableForm({ ...emptyDeliverableForm }) } }}
                    title={editingDeliverable ? "Edit Deliverable" : "Add Deliverable"}
                    description={editingDeliverable ? `Update ${editingDeliverable.name}.` : `Add a deliverable to ${selectedService.name}.`}
                    pending={isPending}
                    submitLabel={editingDeliverable ? "Save changes" : "Add"}
                    pendingLabel={editingDeliverable ? "Saving..." : "Adding..."}
                    onSubmit={handleAddDeliverable}
                    trigger={<DialogTrigger asChild><Button size="sm"><Plus className="h-4 w-4 mr-1" />Add</Button></DialogTrigger>}
                  >
                    <div className="space-y-4">
                      <div><Label htmlFor="deliverable-name">Name *</Label><Input id="deliverable-name" required value={deliverableForm.name} onChange={e => setDeliverableForm(f => ({ ...f, name: e.target.value }))} /></div>
                      <div><Label htmlFor="deliverable-description">Description</Label><Input id="deliverable-description" value={deliverableForm.description} onChange={e => setDeliverableForm(f => ({ ...f, description: e.target.value }))} /></div>
                      <div><Label htmlFor="deliverable-hours">Estimated Hours</Label><Input id="deliverable-hours" type="number" min={0} step="0.5" value={deliverableForm.estimatedHours} onChange={e => setDeliverableForm(f => ({ ...f, estimatedHours: e.target.value }))} /></div>
                    </div>
                  </FormDialog>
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
                        <div className="flex shrink-0 items-center gap-1">
                          <Button variant="ghost" size="icon" aria-label={`Edit deliverable ${d.name}`} onClick={() => { setEditingDeliverable(d); setDeliverableForm({ name: d.name, description: d.description ?? "", estimatedHours: d.estimatedHours != null ? String(d.estimatedHours) : "" }) }}>
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={`Delete deliverable ${d.name}`} onClick={() => handleDeleteDeliverable(d.$id)}>
                            <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                          </Button>
                        </div>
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
      <FormDialog
        open={!!editingService}
        onOpenChange={open => { if (!open) { setEditingService(null); setForm({ ...emptyServiceForm }) } }}
        title="Edit Service"
        description="Update service details."
        pending={isPending}
        submitLabel="Save"
        pendingLabel="Saving..."
        onSubmit={handleUpdate}
      >
        <div className="space-y-4">
          <ServiceFormFields idPrefix="edit" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
        </div>
      </FormDialog>
    </div>
  )
}
