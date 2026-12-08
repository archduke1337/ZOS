"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate } from "@/lib/ui/dates"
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { useCaseStudies, useProjects } from "@/hooks/use-data"
import { createCaseStudy, updateCaseStudy, deleteCaseStudy } from "@/lib/appwrite/data-actions"
import type { CaseStudy } from "@/lib/appwrite/types"
import { isSafeHttpUrl } from "@/lib/validations/url"
import { useToast } from "@/hooks/use-toast"
import { Plus, BookOpen, Trash2, MoreHorizontal, Pencil, ExternalLink, Globe, Eye } from "lucide-react"
import { confirmDelete } from "@/lib/ui/confirm"
import { caseStudyStatusConfig } from "@/lib/ui/status"

const statusConfig = caseStudyStatusConfig

interface CaseStudyForm {
  title: string
  description: string
  projectId: string
  industry: string
  liveUrl: string
  status: string
}

const emptyForm: CaseStudyForm = { title: "", description: "", projectId: "", industry: "", liveUrl: "", status: "draft" }

export function CaseStudiesPage() {
  const { caseStudies, isLoading, mutate } = useCaseStudies()
  const { projects } = useProjects()
  const { toast } = useToast()

  const [createOpen, setCreateOpen] = useState(false)
  const [editingStudy, setEditingStudy] = useState<CaseStudy | null>(null)
  const [viewingStudy, setViewingStudy] = useState<CaseStudy | null>(null)
  const [form, setForm] = useState<CaseStudyForm>({ ...emptyForm })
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
        setForm({ ...emptyForm })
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
        setForm({ ...emptyForm })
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
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />New Case Study</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>New Case Study</DialogTitle>
              <DialogDescription>Create a new portfolio case study.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div><Label>Title *</Label><Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></div>
              <div><Label>Description</Label><Textarea rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label>Project</Label>
                  <Select value={form.projectId} onValueChange={v => setForm(f => ({ ...f, projectId: v }))}>
                    <SelectTrigger><SelectValue placeholder="Link to project" /></SelectTrigger>
                    <SelectContent>
                      {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div><Label>Industry</Label><Input value={form.industry} onChange={e => setForm(f => ({ ...f, industry: e.target.value }))} placeholder="e.g. SaaS, Healthcare" /></div>
              </div>
              <div><Label>Live URL</Label><Input type="url" value={form.liveUrl} onChange={e => setForm(f => ({ ...f, liveUrl: e.target.value }))} placeholder="https://..." /></div>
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
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><BookOpen className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Total</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Globe className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.published}</p><p className="text-sm text-muted-foreground">Published</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><Pencil className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-bold">{stats.draft}</p><p className="text-sm text-muted-foreground">Drafts</p></div></div></CardContent></Card>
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
        <Card><CardContent className="py-12 text-center text-muted-foreground">{filterStatus !== "all" ? "No case studies with this status." : "No case studies yet."}</CardContent></Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(cs => {
            const cfg = statusConfig[cs.status] || statusConfig.draft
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
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${cs.title}`}><MoreHorizontal className="h-4 w-4" aria-hidden="true" /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEdit(cs)}><Pencil className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(cs.$id)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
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
              <Badge variant={statusConfig[viewingStudy?.status || "draft"]?.variant}>{statusConfig[viewingStudy?.status || "draft"]?.label}</Badge>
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
      <Dialog open={!!editingStudy} onOpenChange={open => { if (!open) { setEditingStudy(null); setForm({ ...emptyForm }) } }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Case Study</DialogTitle>
            <DialogDescription>Update case study details.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div><Label>Title *</Label><Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} /></div>
            <div><Label>Description</Label><Textarea rows={4} value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} /></div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Project</Label>
                <Select value={form.projectId} onValueChange={v => setForm(f => ({ ...f, projectId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Link to project" /></SelectTrigger>
                  <SelectContent>
                    {projects.map(p => <SelectItem key={p.$id} value={p.$id}>{p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Industry</Label><Input value={form.industry} onChange={e => setForm(f => ({ ...f, industry: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Live URL</Label><Input type="url" value={form.liveUrl} onChange={e => setForm(f => ({ ...f, liveUrl: e.target.value }))} /></div>
              <div>
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditingStudy(null); setForm({ ...emptyForm }) }}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={isPending}>{isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
