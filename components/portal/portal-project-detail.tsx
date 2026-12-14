"use client"

import Link from "next/link"
import { useState, useTransition, type FormEvent } from "react"
import { ArrowLeft, Download, FileText } from "lucide-react"
import { usePortalClient, usePortalProjectComments, usePortalProjectDetail } from "@/hooks/use-data"
import {
  addPortalProjectComment,
  approvePortalMilestone,
  createPortalDocumentDownloadUrl,
  uploadPortalDocument,
} from "@/lib/appwrite/data-actions"
import { formatDate, formatDateTime } from "@/lib/dates"
import { computeFileSha256, documentUploadError } from "@/lib/documents/upload"
import { useToast } from "@/hooks/use-toast"
import { toastActionError } from "@/lib/ui/action-error"
import { confirmAction } from "@/lib/ui/confirm"
import { getStatusMeta, milestoneStatusConfig, projectStatusConfig, taskStatusConfig } from "@/lib/ui/status"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { DataLoadError } from "@/components/ui/data-load-error"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PageHeading } from "@/components/ui/page-heading"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"

function formatFileSize(bytes: number | null) {
  if (!bytes) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function PortalProjectDetail({ projectId }: { projectId: string }) {
  const { detail, isLoading, isError, mutate } = usePortalProjectDetail(projectId)
  const { comments, isLoading: commentsLoading, isError: commentsError, mutate: mutateComments } = usePortalProjectComments(projectId)
  const { client: portalClient, isLoading: clientLoading } = usePortalClient()
  // While the portal client is still loading, role is unknown — treat as
  // not-yet-writable instead of flashing "view-only" at writers.
  const canWrite = !clientLoading && portalClient?.role !== "viewer" && portalClient !== null
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()
  const [approvingId, setApprovingId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)
  const [commentBody, setCommentBody] = useState("")
  const [selection, setSelection] = useState<{ file: File; uploadId: string } | null>(null)
  const selectedFile = selection?.file
  const uploadIssue = selectedFile ? documentUploadError(selectedFile) : null

  function handleApprove(milestoneId: string, milestoneName: string) {
    startTransition(async () => {
      if (!(await confirmAction(`Approve "${milestoneName}"? This records your acceptance of this milestone and cannot be undone here.`))) return
      setApprovingId(milestoneId)
      try {
        await approvePortalMilestone(milestoneId)
      } catch (error) {
        toastActionError(toast, error, "Could not approve this milestone. Try again.")
        setApprovingId(null)
        return
      }
      setApprovingId(null)
      toast({ title: "Milestone approved" })
      void mutate()
    })
  }

  async function handleDownload(documentId: string) {
    setDownloadingId(documentId)
    try {
      const url = await createPortalDocumentDownloadUrl(documentId)
      if (!url) throw new Error("Download unavailable")
      const opened = window.open(url, "_blank", "noopener,noreferrer")
      if (!opened) {
        toast({ title: "Popup blocked", description: "Your browser blocked the download. Allow popups for this site, then tap Download again.", variant: "destructive" })
      }
    } catch (error) {
      toastActionError(toast, error, "Download unavailable. Refresh and try again.")
    } finally {
      setDownloadingId(null)
    }
  }

  function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selection || uploadIssue || isPending) return
    const uploadSelection = selection
    const form = event.currentTarget
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.set("file", uploadSelection.file)
        formData.set("uploadId", uploadSelection.uploadId)
        formData.set("entityProjectId", projectId)
        const hash = await computeFileSha256(uploadSelection.file)
        if (hash) formData.set("contentHash", hash)
        await uploadPortalDocument(formData)
      } catch (error) {
        toastActionError(toast, error, "Upload failed. Retry or select the file again.")
        return
      }
      toast({ title: "Document uploaded", description: uploadSelection.file.name })
      setSelection(null)
      form.reset()
      void mutate()
    })
  }

  function handleAddComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const body = commentBody.trim()
    if (!body || isPending) return
    startTransition(async () => {
      try {
        await addPortalProjectComment(projectId, body)
      } catch (error) {
        toastActionError(toast, error, "Could not post your comment. Try again.")
        return
      }
      setCommentBody("")
      void mutateComments()
    })
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-11 w-40" />
        <Skeleton className="h-24" />
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  if (isError || !detail) {
    return (
      <div className="space-y-6">
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/portal/projects"><ArrowLeft className="mr-2 h-4 w-4" />Back to projects</Link>
        </Button>
        <DataLoadError message="Could not load this project." onRetry={() => { void mutate() }} />
      </div>
    )
  }

  const project = detail.project
  const statusMeta = projectStatusConfig[project.status] ?? { label: project.status, variant: "secondary" as const }
  const percent = detail.progress.total > 0 ? Math.round((detail.progress.done / detail.progress.total) * 100) : 0

  return (
    <div className="space-y-6">
      <Button asChild variant="outline" className="min-h-11">
        <Link href="/portal/projects"><ArrowLeft className="mr-2 h-4 w-4" />Back to projects</Link>
      </Button>

      <div className="space-y-3">
        <PageHeading title={project.name} />
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
          <Badge variant="outline">{project.priority} priority</Badge>
          <span className="text-sm text-muted-foreground">
            {detail.progress.done} of {detail.progress.total} milestones complete
          </span>
        </div>
        {project.description && <p className="whitespace-pre-wrap text-sm leading-relaxed">{project.description}</p>}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Progress value={percent} aria-label="Milestone progress" className="h-2 flex-1" />
          <span className="text-sm text-muted-foreground">{percent}%</span>
        </div>
        {project.expectedEndDate && (
          <p className="text-sm text-muted-foreground">Expected by {formatDate(project.expectedEndDate)}</p>
        )}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Milestones</CardTitle>
        </CardHeader>
        <CardContent>
          {detail.milestones.length === 0 ? (
            <EmptyState contentClassName="py-8 text-center text-muted-foreground" message="No milestones yet." />
          ) : (
            <ol className="space-y-4">
              {detail.milestones.map(milestone => {
                const cfg = getStatusMeta(milestoneStatusConfig, milestone.status, "pending")
                const completed = milestone.status === "completed"
                return (
                  <li key={milestone.$id} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-3 w-3 shrink-0 rounded-full border ${completed ? "bg-primary border-primary" : "bg-background border-muted-foreground/50"}`}
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className={`font-medium ${completed ? "" : "text-muted-foreground"}`}>{milestone.name}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2">
                          <Badge variant={cfg.variant}>{cfg.label}</Badge>
                          {milestone.dueDate && (
                            <span className="text-xs text-muted-foreground">Due {formatDate(milestone.dueDate)}</span>
                          )}
                        </div>
                      </div>
                      <div className="shrink-0">
                        {milestone.clientApprovedAt ? (
                          <Badge variant="secondary">Approved {formatDate(milestone.clientApprovedAt)}</Badge>
                        ) : completed && canWrite ? (
                          <Button
                            size="sm"
                            className="min-h-11 sm:min-h-8"
                            disabled={isPending || approvingId === milestone.$id}
                            onClick={() => handleApprove(milestone.$id, milestone.name)}
                          >
                            {approvingId === milestone.$id ? "Approving…" : "Approve milestone"}
                          </Button>
                        ) : completed ? (
                          <span className="text-xs text-muted-foreground">Awaiting your approval</span>
                        ) : null}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Tasks</CardTitle>
        </CardHeader>
        <CardContent>
          {detail.tasks.length === 0 ? (
            <EmptyState contentClassName="py-8 text-center text-muted-foreground" message="No tasks yet." />
          ) : (
            <ul className="divide-y">
              {detail.tasks.map(task => {
                const cfg = getStatusMeta(taskStatusConfig, task.status, "todo")
                const milestone = task.milestoneId ? detail.milestones.find(row => row.$id === task.milestoneId) : null
                return (
                  <li key={task.$id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="font-medium">{task.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {milestone ? `${milestone.name} · ` : ""}{task.assigneeName ?? "Unassigned"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {task.dueDate && <span className="text-xs text-muted-foreground">Due {formatDate(task.dueDate)}</span>}
                      <Badge variant={cfg.variant}>{cfg.label}</Badge>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Documents</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {detail.documents.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents shared yet.</p>
          ) : (
            <ul className="divide-y">
              {detail.documents.map(doc => (
                <li key={doc.$id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-2">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0">
                      <p className="break-words font-medium">{doc.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {doc.mimeType?.split("/")[1] ?? "file"} · {formatFileSize(doc.size)} · {formatDate(doc.$createdAt)}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="min-h-11 shrink-0 sm:min-h-8"
                    disabled={downloadingId === doc.$id}
                    onClick={() => { void handleDownload(doc.$id) }}
                  >
                    <Download className="mr-2 h-4 w-4" />
                    {downloadingId === doc.$id ? "Opening…" : "Download"}
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {canWrite ? (
            <form onSubmit={handleUpload} className="space-y-3 border-t pt-4">
              <div>
                <Label htmlFor="portal-document-file">Upload a document</Label>
                <Input
                  id="portal-document-file"
                  type="file"
                  disabled={isPending}
                  onChange={event => {
                    const file = event.target.files?.[0]
                    setSelection(file ? { file, uploadId: crypto.randomUUID() } : null)
                  }}
                  className="mt-1 cursor-pointer"
                />
              </div>
              {selectedFile && (
                <p className="text-sm text-muted-foreground">{selectedFile.name} · {formatFileSize(selectedFile.size)}</p>
              )}
              {uploadIssue && <p role="alert" className="text-sm text-destructive">{uploadIssue}</p>}
              <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={isPending || !selectedFile || !!uploadIssue}>
                {isPending ? "Uploading…" : "Upload document"}
              </Button>
            </form>
          ) : (
            <p role="status" className="border-t pt-4 text-sm text-muted-foreground">Your portal access is view-only.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Comments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {commentsLoading ? (
            <Skeleton className="h-24" />
          ) : commentsError ? (
            <DataLoadError message="Could not load comments." onRetry={() => { void mutateComments() }} />
          ) : comments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No comments yet. Start the conversation below.</p>
          ) : (
            <div className="space-y-3">
              {comments.map(comment => {
                const isStaff = comment.authorType === "staff"
                return (
                  <div key={comment.$id} className={`flex ${isStaff ? "justify-start" : "justify-end"}`}>
                    <div className={`max-w-[85%] rounded-lg border p-3 sm:max-w-[75%] ${isStaff ? "bg-muted-bg/40" : "border-primary/20 bg-primary/10"}`}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{comment.userName}</span>
                        {isStaff
                          ? <Badge variant="secondary">Agency</Badge>
                          : <Badge variant="outline">You</Badge>}
                        <span className="text-xs text-muted-foreground">{formatDateTime(comment.$createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.body}</p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {canWrite ? (
            <form onSubmit={handleAddComment} className="space-y-3 border-t pt-4">
              <div>
                <Label htmlFor="portal-project-comment">Add a comment</Label>
                <Textarea
                  id="portal-project-comment"
                  value={commentBody}
                  onChange={event => setCommentBody(event.target.value)}
                  placeholder="Write a comment…"
                  maxLength={2000}
                  rows={3}
                  className="mt-1"
                />
              </div>
              <Button type="submit" className="min-h-11 w-full sm:w-auto" disabled={isPending || !commentBody.trim()}>
                {isPending ? "Posting…" : "Post comment"}
              </Button>
            </form>
          ) : (
            <p role="status" className="border-t pt-4 text-sm text-muted-foreground">Your portal access is view-only. Contact your agency to comment.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
