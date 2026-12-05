"use client"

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
import { createDocument as createDocRecord, deleteDocument as deleteDocRecord, getDocuments } from "@/lib/appwrite/data-actions"
import { uploadDocumentFile, getFileUrl, deleteFile } from "@/lib/appwrite/storage-actions"
import { appwriteConfig } from "@/lib/appwrite/config"
import type { Document as AMSDocument } from "@/lib/appwrite/types"
import { useToast } from "@/hooks/use-toast"
import useSWR from "swr"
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
  const { data: documents, isLoading, mutate } = useSWR<AMSDocument[]>(
    ["documents"],
    () => getDocuments(),
    { revalidateOnFocus: true, refreshInterval: 30000 },
  )
  const { toast } = useToast()

  const [uploadOpen, setUploadOpen] = useState(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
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

  function handleUpload() {
    if (!selectedFile) {
      toast({ title: "No file selected", variant: "destructive" })
      return
    }
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.append("file", selectedFile)
        const uploaded = await uploadDocumentFile(formData)
        if (!uploaded) throw new Error("Upload failed")
        await createDocRecord({
          name: selectedFile.name,
          fileId: uploaded.fileId,
          bucketId: appwriteConfig.buckets.documents,
          mimeType: uploaded.mimeType || undefined,
          size: uploaded.size,
        })
        toast({ title: "Document uploaded", description: selectedFile.name })
        setUploadOpen(false)
        setSelectedFile(null)
        mutate()
      } catch {
        toast({ title: "Error", description: "Failed to upload document", variant: "destructive" })
      }
    })
  }

  function handleDelete(doc: AMSDocument) {
    startTransition(async () => {
      try {
        await deleteDocRecord(doc.$id)
        try { await deleteFile(doc.bucketId, doc.fileId) } catch { /* file may already be gone */ }
        toast({ title: "Deleted", description: "Document removed" })
        mutate()
      } catch {
        toast({ title: "Error", description: "Failed to delete document", variant: "destructive" })
      }
    })
  }

  async function handleDownload(doc: AMSDocument) {
    try {
      const url = await getFileUrl(doc.bucketId, doc.fileId)
      if (!url) throw new Error("No download URL")
      window.open(url, "_blank")
    } catch {
      toast({ title: "Error", description: "Failed to get download link", variant: "destructive" })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <PageHeading title="Documents" description="Project files and supporting records." />
        </div>
        <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />Upload</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Upload Document</DialogTitle>
              <DialogDescription>Select a file to upload to the document library.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>File</Label>
                <Input
                  type="file"
                  onChange={e => setSelectedFile(e.target.files?.[0] || null)}
                  className="cursor-pointer"
                />
              </div>
              {selectedFile && (
                <div className="text-sm text-muted-foreground">
                  {selectedFile.name} · {formatFileSize(selectedFile.size)}
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => { setUploadOpen(false); setSelectedFile(null) }}>Cancel</Button>
              <Button onClick={handleUpload} disabled={isPending || !selectedFile}>{isPending ? "Uploading..." : "Upload"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4">
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><FileText className="h-5 w-5 text-neutral-500" /><div><p className="text-2xl font-bold">{stats.total}</p><p className="text-sm text-muted-foreground">Documents</p></div></div></CardContent></Card>
        <Card><CardContent className="pt-6"><div className="flex items-center gap-3"><HardDrive className="h-5 w-5 text-muted-foreground" /><div><p className="text-2xl font-bold">{formatFileSize(stats.totalSize)}</p><p className="text-sm text-muted-foreground">Total Size</p></div></div></CardContent></Card>
      </div>

      {/* Search */}
      <div>
        <Input placeholder="Search documents..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="max-w-sm" />
      </div>

      {/* Table */}
      {isLoading ? (
        <TableSkeleton />
      ) : filteredDocs.length === 0 ? (
        <Card><CardContent className="py-12 text-center text-muted-foreground">{searchQuery ? "No matching documents." : "No documents have been uploaded."}</CardContent></Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead isRowHeader>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Size</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDocs.map(doc => {
                const Icon = getFileIcon(doc.mimeType)
                return (
                  <TableRow key={doc.$id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Icon className="h-4 w-4 text-muted-foreground" />
                        <span className="font-medium">{doc.name}</span>
                      </div>
                    </TableCell>
                    <TableCell><Badge variant="secondary">{doc.mimeType?.split("/")[1] || "unknown"}</Badge></TableCell>
                    <TableCell>{formatFileSize(doc.size)}</TableCell>
                    <TableCell className="text-muted-foreground">{new Date(doc.$createdAt).toLocaleDateString()}</TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild><Button variant="ghost" size="icon"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleDownload(doc)}><Download className="h-4 w-4 mr-2" />Download</DropdownMenuItem>
                          <DropdownMenuItem className="text-destructive" onClick={() => handleDelete(doc)}><Trash2 className="h-4 w-4 mr-2" />Delete</DropdownMenuItem>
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
    </div>
  )
}
