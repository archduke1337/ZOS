"use client"

import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useMilestones, useProjects } from "@/hooks/use-data"
import { createMilestone, updateMilestone, deleteMilestone } from "@/lib/appwrite/data-actions"
import type { Milestone } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { Plus, Flag, Trash2, MoreHorizontal, Pencil, CheckCircle2, Clock, AlertCircle } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "destructive" | "outline" }> = {
  pending: { label: "Pending", variant: "outline" },
  in_progress: { label: "In Progress", variant: "default" },
  completed: { label: "Completed", variant: "secondary" },
}

interface MilestoneForm {
  name: string
  description: string
  dueDate: string
  sortOrder: string
  status: string
}

const emptyForm: MilestoneForm = { name: "", description: "", dueDate: "", sortOrder: "0", status: "pending" }

export function MilestonesPage() {
  const { projects } = useProjects()
  const [selectedProject, setSelectedProject] = useState<string>("")
  const { milestones, isLoading, mutate } = useMilestones(selectedProject || undefined)
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null)
  const [form, setForm] = useState<MilestoneForm>({ ...emptyForm })
  const [isPending, startTransition] = useTransition()

  const stats = useMemo(() => {
    const total = milestones.length
    const completed = milestones.filter(m => m.status === "completed").length
    const inProgress = milestones.filter(m => m.status === "in_progress").length
    const overdue = milestones.filter(m => m.dueDate && new Date(m.dueDate) < new Date() && m.status !== "completed").length
    return { total, completed, inProgress, overdue }
  }, [milestones])

  function openEdit(m: Milestone) {
    setEditingMilestone(m)
    setForm({
      name: m.name,
      description: m.description || "",
      dueDate: m.dueDate ? m.dueDate.split("T")[0] : "",
      sortOrder: String(m.sortOrder),
      status: m.status,
    })
  }

  function handleCreate() {
    if (!form.name || !selectedProject) {
      toast({ title: "Validation Error", description: "Project and name are required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createMilestone({
          projectId: selectedProject,
          name: form.name,
          description: form.description || undefined,
          dueDate: form.dueDate || undefined,
          sortOrder: Number(form.sortOrder) || 0,
        })
        toast({ title: "Milestone created", description: form.name })
        setCreateOpen(false)
        setForm({ ...emptyForm })
        mutate()
      } catch {
        toast({ title: "Error", description: "Failed to create milestone", variant: "destructive" })
      }
    })
  }

  function handleUpdate() {
    if (!editingMilestone || !form.name) return
    startTransition(async () => {
      try {
        await updateMilestone(editingMilestone.$id, {
          name: form.name,
          description: form.description || null,
          dueDate: form.dueDate || null,
          sortOrder: Number(form.sortOrder) || 0,
          status: form.status,
        })
        toast({ title: "Milestone updated" })
        setEditingMilestone(null)
        setForm({ ...emptyForm })
        mutate()
      } catch {
        toast({ title: "Error", description: "Failed to update milestone", variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    if (!confirmDelete("this milestone", "Its tasks are kept and unlinked.")) return
    startTransition(async () => {
      try {
        await deleteMilestone(id)
        toast({ title: "Deleted", description: "Milestone removed" })
        mutate()
      } catch {
        toast({ title: "Error", description: "Failed to delete milestone", variant: "destructive" })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Milestones" description="Project checkpoints and due dates." />
        </div>
      </div>

      {/* Project Selector */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <Label>Project</Label>
            <Select value={selectedProject} onValueChange={setSelectedProject}>
              <SelectTrigger className="w-[300px]">
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => (
                  <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedProject && (
              <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                <DialogTrigger asChild>
                  <Button><Plus className="h-4 w-4 mr-2" />Add Milestone</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>New Milestone</DialogTitle>
                    <DialogDescription>Add a milestone to track project progress.</DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div><Label>Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
                    <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
                    <div className="grid grid-cols-2 gap-4">
                      <div><Label>Due Date</Label><Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} /></div>
                      <div><Label>Sort Order</Label><Input type="number" value={form.sortOrder} onChange={e => setForm(f => ({ ...f, sortOrder: e.target.value }))} /></div>
                    </div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                    <Button onClick={handleCreate} disabled={isPending}>{isPending ? "Creating..." : "Create"}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      {selectedProject && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Flag className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div></div></CardContent></Card>
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Clock className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.inProgress}</p><p className="text-sm text-muted-foreground">In Progress</p></div></div></CardContent></Card>
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.completed}</p><p className="text-sm text-muted-foreground">Completed</p></div></div></CardContent></Card>
          <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><AlertCircle className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.overdue}</p><p className="text-sm text-muted-foreground">Overdue</p></div></div></CardContent></Card>
        </div>
      )}

      {/* Table */}
      {!selectedProject ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">Select a project to view its milestones.</CardContent></Card>
      ) : isLoading ? (
        <TableSkeleton />
      ) : milestones.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">This project has no milestones.</CardContent></Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead isRowHeader>#</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {milestones.map((m) => {
                const cfg = statusConfig[m.status] || statusConfig.pending
                return (
                  <TableRow key={m.$id}>
                    <TableCell className="font-mono text-muted-foreground">{m.sortOrder}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell><Badge variant={cfg.variant}>{cfg.label}</Badge></TableCell>
                    <TableCell>{m.dueDate ? new Date(m.dueDate).toLocaleDateString() : "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-muted-foreground">{m.description || "—"}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label="Milestone actions"><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => openEdit(m)}><Pencil className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(m.$id)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Edit Dialog */}
      <Dialog open={!!editingMilestone} onOpenChange={open => { if (!open) { setEditingMilestone(null); setForm({ ...emptyForm }) } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Milestone</DialogTitle>
            <DialogDescription>Update milestone details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Name *</Label><Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div><Label>Description</Label><Textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Due Date</Label><Input type="date" value={form.dueDate} onChange={e => setForm(f => ({ ...f, dueDate: e.target.value }))} /></div>
              <div><Label>Sort Order</Label><Input type="number" value={form.sortOrder} onChange={e => setForm(f => ({ ...f, sortOrder: e.target.value }))} /></div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending</SelectItem>
                    <SelectItem value="in_progress">In Progress</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingMilestone(null); setForm({ ...emptyForm }) }}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
