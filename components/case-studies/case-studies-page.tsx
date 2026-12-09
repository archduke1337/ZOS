"use client"

import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { FormDialog } from "@/components/ui/form-dialog"
import { CaseStudyFormFields, emptyCaseStudyForm, type CaseStudyFormData } from "./case-study-form-fields"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { RowActionsMenu } from "@/components/ui/row-actions-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useCaseStudies, useProjects } from "@/hooks/use-data"
import { createCaseStudy, updateCaseStudy, deleteCaseStudy } from "@/lib/appwrite/data-actions"
import type { CaseStudy } from "@/lib/appwrite/types"
import { isSafeHttpUrl } from "@/lib/validations/url"
import { useToast } from "@/hooks/use-toast"
import { Plus, BookOpen, Pencil, ExternalLink, Globe, Eye } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { caseStudyStatusConfig, getStatusMeta } from "@/lib/ui/status"

const statusConfig = caseStudyStatusConfig

export function CaseStudiesPage() {
  const { caseStudies, isLoading, mutate } = useCaseStudies()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingStudy, setEditingStudy] = useState<CaseStudy | null>(null)
  const [viewingStudy, setViewingStudy] = useState<CaseStudy | null>(null)
  const [form, setForm] = useState<CaseStudyFormData>({ ...emptyCaseStudyForm })
  const [isPending, startTransition] = useTransition()
  const [filterStatus, setFilterStatus] = useState<string>("all")

  const stats = useMemo(() => {
    const total = caseStudies.length
    const published = caseStudies.filter(c => c.status === "published").length
    const draft = caseStudies.filter(c => c.status === "draft").length
    return { total, published, draft }
  }, [caseStudies])

  const filtered = useMemo(() => {
    if (filterStatus === "all") return caseStudies
    return caseStudies.filter(c => c.status === filterStatus)
  }, [caseStudies, filterStatus])

  function getProjectName(id: string | null) {
    if (!id) return "—"
    return projects.find(p => p.$id === id)?.name || "Unknown"
  }

  function openEdit(cs: CaseStudy) {
    setEditingStudy(cs)
    setForm({
      title: cs.title,
      description: cs.description || "",
      projectId: cs.projectId || "",
      industry: cs.industry || "",
      liveUrl: cs.liveUrl || "",
      status: cs.status,
    })
  }

  function handleCreate() {
    if (!form.title) {
      toast({ title: "Validation Error", description: "Title is required", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        await createCaseStudy({
          title: form.title,
          description: form.description || undefined,
          projectId: form.projectId || undefined,
          industry: form.industry || undefined,
          liveUrl: form.liveUrl || undefined,
        })
        toast({ title: "Case study created", description: form.title })
        setCreateOpen(false)
        setForm({ ...emptyCaseStudyForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to create case study"), variant: "destructive" })
      }
    })
  }

  function handleUpdate() {
    if (!editingStudy || !form.title) return
    startTransition(async () => {
      try {
        await updateCaseStudy(editingStudy.$id, {
          title: form.title,
          description: form.description || null,
          projectId: form.projectId || null,
          industry: form.industry || null,
          liveUrl: form.liveUrl || null,
          status: form.status,
        })
        toast({ title: "Case study updated" })
        setEditingStudy(null)
        setForm({ ...emptyCaseStudyForm })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to update case study"), variant: "destructive" })
      }
    })
  }

  function handleDelete(id: string) {
    if (!confirmDelete("this case study")) return
    startTransition(async () => {
      try {
        await deleteCaseStudy(id)
        toast({ title: "Deleted", description: "Case study removed" })
        mutate()
      } catch (error) {
        toast({ title: "Error", description: actionErrorMessage(error, "Failed to delete"), variant: "destructive" })
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Case studies" description="Project outcomes and portfolio records." />
        </div>
        <FormDialog
          open={createOpen}
          onOpenChange={setCreateOpen}
          title="New Case Study"
          description="Create a new portfolio case study."
          pending={isPending}
          submitLabel="Create"
          pendingLabel="Creating..."
          onSubmitClick={handleCreate}
          contentClassName="max-w-lg"
          trigger={<DialogTrigger asChild><Button><Plus className="h-4 w-4 mr-2" />New Case Study</Button></DialogTrigger>}
        >
          <div className="space-y-4">
            <CaseStudyFormFields idPrefix="create" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} projects={projects} />
          </div>
        </FormDialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <StatCard icon={BookOpen} label="Total" value={stats.total} iconClassName="h-5 w-5 text-neutral-500" />
        <StatCard icon={Globe} label="Published" value={stats.published} iconClassName="h-5 w-5 text-neutral-500" />
        <StatCard icon={Pencil} label="Drafts" value={stats.draft} />
      </div>

      {/* Filter */}
      <div className="flex gap-2">
        {["all", "draft", "published"].map(s => (
          <Button key={s} variant={filterStatus === s ? "default" : "outline"} size="sm" onClick={() => setFilterStatus(s)}>
            {s === "all" ? "All" : s.charAt(0).toUpperCase() + s.slice(1)}
          </Button>
        ))}
      </div>

      {/* Grid */}
      {isLoading ? (
        <TableSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState message={filterStatus !== "all" ? "No case studies with this status." : "No case studies yet."} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(cs => {
            const cfg = getStatusMeta(statusConfig, cs.status, "draft")
            return (
              <Card key={cs.$id} className="flex flex-col">
                <CardContent className="pt-6 flex-1 space-y-3">
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <h3 className="font-semibold">{cs.title}</h3>
                      {cs.industry && <Badge variant="secondary">{cs.industry}</Badge>}
                    </div>
                    <Badge variant={cfg.variant}>{cfg.label}</Badge>
                  </div>
                  <p className="text-sm text-muted-foreground line-clamp-3">{cs.description || "No description"}</p>
                  <div className="text-xs text-muted-foreground">
                    Project: {getProjectName(cs.projectId)}
                    {cs.status === "published" && cs.publishedAt && ` · Published ${formatDate(cs.publishedAt)}`}
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                    {cs.liveUrl && isSafeHttpUrl(cs.liveUrl) && (
                      <Button variant="outline" size="sm" onClick={() => window.open(cs.liveUrl!, "_blank", "noopener,noreferrer")}>
                        <ExternalLink className="h-3 w-3 mr-1" />Live
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => setViewingStudy(cs)}>
                      <Eye className="h-3 w-3 mr-1" />View
                    </Button>
                    <RowActionsMenu label={`Actions for ${cs.title}`} onEdit={() => openEdit(cs)} onDelete={() => handleDelete(cs.$id)} />
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* View Dialog */}
      <Dialog open={!!viewingStudy} onOpenChange={open => { if (!open) setViewingStudy(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{viewingStudy?.title}</DialogTitle>
            <DialogDescription>
              {viewingStudy?.industry && <Badge variant="secondary" className="mr-2">{viewingStudy.industry}</Badge>}
              <Badge variant={getStatusMeta(statusConfig, viewingStudy?.status || "draft", "draft").variant}>{getStatusMeta(statusConfig, viewingStudy?.status || "draft", "draft").label}</Badge>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <p className="text-sm">{viewingStudy?.description || "No description"}</p>
            <div className="text-sm text-muted-foreground">
              <p>Project: {getProjectName(viewingStudy?.projectId || null)}</p>
              {viewingStudy?.liveUrl && isSafeHttpUrl(viewingStudy.liveUrl) && <p>URL: <a href={viewingStudy.liveUrl} target="_blank" rel="noopener noreferrer" className="text-primary underline">{viewingStudy.liveUrl}</a></p>}
              {viewingStudy?.status === "published" && viewingStudy.publishedAt && <p>Published: {formatDate(viewingStudy.publishedAt)}</p>}
              <p>Created: {viewingStudy?.$createdAt ? formatDate(viewingStudy.$createdAt) : "—"}</p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <FormDialog
        open={!!editingStudy}
        onOpenChange={open => { if (!open) { setEditingStudy(null); setForm({ ...emptyCaseStudyForm }) } }}
        title="Edit Case Study"
        description="Update case study details."
        pending={isPending}
        submitLabel="Save"
        pendingLabel="Saving..."
        onSubmitClick={handleUpdate}
        contentClassName="max-w-lg"
      >
        <div className="space-y-4">
          <CaseStudyFormFields idPrefix="edit" values={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} projects={projects} showStatus />
        </div>
      </FormDialog>
    </div>
  )
}
