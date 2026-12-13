"use client"

import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate, isOverdueDate, localDateKey } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo, type FormEvent } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { DialogTrigger } from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { MilestoneFormFields, emptyMilestoneForm, type MilestoneFormData } from "./milestone-form-fields"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useMilestones, useProjects } from "@/hooks/use-data"
import { createMilestone, updateMilestone, deleteMilestone } from "@/lib/appwrite/data-actions"
import type { Milestone } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { Plus, Flag, CheckCircle2, Clock, AlertCircle } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { getStatusMeta, milestoneStatusConfig } from "@/lib/ui/status"

const statusConfig = milestoneStatusConfig

export function MilestonesPage() {
  const { projects, isLoading: projectsLoading } = useProjects()
  const [selectedProject, setSelectedProject] = useState<string>("")
  const { milestones, isLoading, mutate } = useMilestones(selectedProject || undefined)
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingMilestone, setEditingMilestone] = useState<Milestone | null>(null)
  const [form, setForm] = useState<MilestoneFormData>({ ...emptyMilestoneForm })
  const [isPending, startTransition] = useTransition()

  const stats = useMemo(() => {
    const total = milestones.length
    const completed = milestones.filter(m => m.status === "completed").length
    const inProgress = milestones.filter(m => m.status === "in_progress").length
    const overdue = milestones.filter(m => isOverdueDate(m.dueDate) && m.status !== "completed").length
    return { total, completed, inProgress, overdue }
  }, [milestones])

  function openEdit(m: Milestone) {
    setEditingMilestone(m)
    setForm({
      name: m.name,
      description: m.description || "",
      dueDate: localDateKey(m.dueDate),
      sortOrder: String(m.sortOrder),
      status: m.status,
    })
  }

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
        setForm({ ...emptyMilestoneForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to create milestone"), variant: "destructive" })
      }
    })
  }

  function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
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
        setForm({ ...emptyMilestoneForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update milestone"), variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    startTransition(async () => {
      if (!(await confirmDelete("this milestone", "Its tasks are kept and unlinked."))) return
      try {
        await deleteMilestone(id)
        toast({ title: "Deleted", description: "Milestone removed" })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete milestone"), variant: "destructive" })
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
          <div className="flex flex-col items-stretch gap-4 sm:flex-row sm:items-center">
            <Label>Project</Label>
            <Select value={selectedProject} onValueChange={setSelectedProject} isDisabled={projectsLoading}>
              <SelectTrigger className="w-full sm:w-[300px]">
                <SelectValue placeholder={projectsLoading ? "Loading projects…" : "Select a project"} />
              </SelectTrigger>
              <SelectContent>
                {projects.map(p => (
                  <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedProject && (
              <FormDialog
                open={createOpen}
                onOpenChange={setCreateOpen}
                title="New Milestone"
                description="Add a milestone to track project progress."
                pending={isPending}
                submitLabel="Create"
                pendingLabel="Creating..."
                onSubmit={handleCreate}
                trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />Add Milestone</Button></DialogTrigger>}
              >
                <div className="space-y-4">
                  <MilestoneFormFields idPrefix="create" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />
                </div>
              </FormDialog>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stats */}
      {selectedProject && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={Flag} label="Total" value={stats.total} />
          <StatCard icon={Clock} label="In Progress" value={stats.inProgress} iconClassName="h-5 w-5 text-muted-foreground" />
          <StatCard icon={CheckCircle2} label="Completed" value={stats.completed} iconClassName="h-5 w-5 text-muted-foreground" />
          <StatCard icon={AlertCircle} label="Overdue" value={stats.overdue} iconClassName="h-5 w-5 text-muted-foreground" />
        </div>
      )}

      {/* Table */}
      {!selectedProject ? (
        <EmptyState message="Select a project to view its milestones." />
      ) : isLoading ? (
        <TableSkeleton />
      ) : milestones.length === 0 ? (
        <EmptyState message="This project has no milestones." />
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
                const cfg = getStatusMeta(statusConfig, m.status, "pending")
                return (
                  <TableRow key={m.$id}>
                    <TableCell className="font-mono text-muted-foreground">{m.sortOrder}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={cfg.variant}>{cfg.label}</Badge>
                        {m.clientApprovedAt && (
                          <Badge variant="secondary">Client approved {formatDate(m.clientApprovedAt)}</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{m.dueDate ? formatDate(m.dueDate) : "—"}</TableCell>
                    <TableCell className="max-w-[200px] truncate text-muted-foreground">{m.description || "—"}</TableCell>
                    <TableCell>
                      <RowActionsMenu label="Milestone actions" onEdit={() => openEdit(m)} onDelete={() => handleDelete(m.$id)} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Edit Dialog */}
      <FormDialog
        open={!!editingMilestone}
        onOpenChange={open => { if (!open) { setEditingMilestone(null); setForm({ ...emptyMilestoneForm }) } }}
        title="Edit Milestone"
        description="Update milestone details."
        pending={isPending}
        submitLabel="Save"
        pendingLabel="Saving..."
        onSubmit={handleUpdate}
      >
        <div className="space-y-4">
          <MilestoneFormFields idPrefix="edit" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} showStatus />
        </div>
      </FormDialog>
    </div>
  )
}
