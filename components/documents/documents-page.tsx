"use client"

import { actionErrorMessage } from "@/lib/ui/action-error"
import { formatDate } from "@/lib/dates"
import { PageHeading } from "@/components/ui/page-heading"

import { useState, useTransition, useMemo } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DocumentLinkDialog } from "./document-link-dialog"
import { Link2 } from "lucide-react"
import { TableSkeleton } from "@/components/dashboard/loading-skeleton"
import { deleteDocument, uploadDocument } from "@/lib/appwrite/data-actions"
import { useDocuments } from "@/hooks/use-data"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { getDocumentDownloadUrl } from "@/lib/appwrite/storage-actions"
import { documentUploadError } from "@/lib/documents/upload"
import type { Document as AMSDocument } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import { Plus, FileText, Trash2, MoreHorizontal, Download, File, Image, FileSpreadsheet, HardDrive } from "lucide-react"

function formatFileSize(bytes: number | null) {
  if (!bytes) return "—"
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function getFileIcon(mimeType: string | null) {
  if (!mimeType) return File
  if (mimeType.startsWith("image/")) return Image
  if (mimeType.includes("spreadsheet") || mimeType.includes("csv")) return FileSpreadsheet
  return FileText
}

export function DocumentsPage() {
  const { documents, isLoading, isError: loadError, mutate } = useDocuments()
  const { toast } = useToast()

  const [uploadOpen, setUploadOpen] = useState(false)
  const [replacesId, setReplacesId] = useState("")
  const [selection, setSelection] = useState<{ file: File; uploadId: string } | null>(null)
  const [linkTarget, setLinkTarget] = useState<{ $id: string; name: string } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AMSDocument | null>(null)
  const selectedFile = selection?.file
  const uploadIssue = selectedFile ? documentUploadError(selectedFile) : null
  const [isPending, startTransition] = useTransition()
  const [searchQuery, setSearchQuery] = useState("")

  const allDocs = useMemo(() => documents || [], [documents])

  const filteredDocs = useMemo(() => {
    if (!searchQuery) return allDocs
    const q = searchQuery.toLowerCase()
    return allDocs.filter(d => d.name.toLowerCase().includes(q))
  }, [allDocs, searchQuery])

  const stats = useMemo(() => {
    const total = allDocs.length
    const totalSize = allDocs.reduce((s, d) => s + (d.size || 0), 0)
    return { total, totalSize }
  }, [allDocs])

  // Documents named as another document's versionOf are superseded by it.
  const supersededIds = useMemo(
    () => new Set(allDocs.flatMap(doc => doc.versionOf ? [doc.versionOf] : [])),
    [allDocs],
  )

  function handleUpload() {
    if (!selection || uploadIssue || isPending) return
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.set("file", selection.file)
        formData.set("uploadId", selection.uploadId)
        if (replacesId) formData.set("replacesId", replacesId)
        // Content hash so a corrected file with the same name+size can never
        // be silently swallowed as a retry of the old upload.
        try {
          const digest = await crypto.subtle.digest("SHA-256", await selection.file.arrayBuffer())
          const hash = [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("")
          formData.set("contentHash", hash)
        } catch {
          // Hashing unavailable (very old browser): upload proceeds without it.
        }
        await uploadDocument(formData)
      } catch (error) {
        toast({ title: "Upload failed", description: actionErrorMessage(error, "Retry the upload or select the file again."), variant: "destructive" })
        return
      }
      toast({ title: "Document uploaded", description: selection.file.name })
      setUploadOpen(false)
      setSelection(null)
      setReplacesId("")
      void mutate()
    })
  }

  function handleDelete() {
    if (!deleteTarget || isPending) return
    startTransition(async () => {
      try {
        await deleteDocument(deleteTarget.$id)
      } catch (error) {
        toast({ title: "Could not remove document", description: actionErrorMessage(error, "Retry to finish removing this file."), variant: "destructive" })
        return
      }
      setDeleteTarget(null)
      toast({ title: "Document removed" })
      void mutate()
    })
  }

  async function handleDownload(doc: AMSDocument) {
    try {
      const url = await getDocumentDownloadUrl(doc.$id)
      if (!url) throw new Error("No download URL")
      window.location.assign(url)
    } catch (error) {
      toast({ title: "Download unavailable", description: actionErrorMessage(error, "Refresh the document list and try again."), variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Documents" description="Project files and supporting records." />
        </div>
        <Dialog open={uploadOpen} onOpenChange={open => {
          if (isPending) return
          setUploadOpen(open)
          if (!open) {
            setSelection(null)
            setReplacesId("")
          }
        }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Upload</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload document</DialogTitle>
              <DialogDescription>Choose a file up to 50 MB.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="document-file">File</Label>
                <Input
                  id="document-file"
                  type="file"
                  disabled={isPending}
                  onChange={event => {
                    const file = event.target.files?.[0]
                    setSelection(file ? { file, uploadId: crypto.randomUUID() } : null)
                  }}
                  className="cursor-pointer"
                />
              </div>
              {selectedFile && (
                <div className="text-sm text-muted-foreground">
                  {selectedFile.name} · {formatFileSize(selectedFile.size)}
                </div>
              )}
              <div>
                <Label htmlFor="document-replaces">Replaces document (optional)</Label>
                <Select value={replacesId || "none"} onValueChange={value => setReplacesId(value === "none" ? "" : value)} isDisabled={isPending}>
                  <SelectTrigger id="document-replaces">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None — new document</SelectItem>
                    {allDocs.map(doc => (
                      <SelectItem key={doc.$id} value={doc.$id}>{doc.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            {uploadIssue && <p role="alert" className="text-sm">{uploadIssue}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={() => { setUploadOpen(false); setSelection(null); setReplacesId("") }}>Cancel</Button>
              <Button onClick={handleUpload} disabled={isPending || !selectedFile || !!uploadIssue}>{isPending ? "Uploading..." : "Upload"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <StatCard icon={FileText} label="Documents" value={stats.total} iconClassName="h-5 w-5 text-muted-foreground" />
        <StatCard icon={HardDrive} label="Total Size" value={formatFileSize(stats.totalSize)} />
      </div>

      {/* Search */}
      <div>
        <Input placeholder="Search documents..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-sm" />
      </div>

      {/* Table */}
      {isLoading ? (
        <TableSkeleton />
      ) : loadError && documents.length === 0 ? (
        <p role="alert">Documents could not be loaded. <Button variant="outline" onClick={() => mutate()}>Retry</Button></p>
      ) : filteredDocs.length === 0 ? (
        <EmptyState message={searchQuery ? "No matching documents." : "No documents have been uploaded."} />
      ) : (
        <Card>
          <Table aria-label="Workspace documents">
            <TableHeader>
              <TableRow>
                <TableHead isRowHeader>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead className="w-12">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDocs.map(doc => {
                const Icon = getFileIcon(doc.mimeType)
                return (
                  <TableRow key={doc.$id}>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{doc.name}</span>
                        {doc.versionOf && (
                          <Badge variant="outline">
                            Version — replaces {allDocs.find(candidate => candidate.$id === doc.versionOf)?.name ?? "earlier document"}
                          </Badge>
                        )}
                        {supersededIds.has(doc.$id) && <Badge variant="secondary">Superseded</Badge>}
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="secondary">{doc.mimeType?.split("/")[1] || "unknown"}</Badge></TableCell>
                    <TableCell>{formatFileSize(doc.size)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(doc.$createdAt)}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={`Actions for ${doc.name}`}><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleDownload(doc)}><Download className="h-4 w-4 mr-2" />Download</DropdownMenuItem>
                          <DropdownMenuItem onClick={() => setLinkTarget(doc)}><Link2 className="h-4 w-4 mr-2" />Attach to…</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => setDeleteTarget(doc)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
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
      <Dialog open={!!deleteTarget} onOpenChange={open => { if (!open && !isPending) setDeleteTarget(null) }}>
        {deleteTarget && (
          <DialogContent showCloseButton={!isPending}>
            <DialogHeader>
              <DialogTitle>Remove document?</DialogTitle>
              <DialogDescription>{deleteTarget.name} will be removed from the document library and any linked records.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button variant="destructive" disabled={isPending} onClick={handleDelete}>{isPending ? "Removing…" : "Remove document"}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>

      <DocumentLinkDialog doc={linkTarget} onClose={() => setLinkTarget(null)} />
    </div>
  )
}
