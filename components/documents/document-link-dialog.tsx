"use client"

import { useState, useTransition } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useProjects, useClients } from "@/hooks/use-data"
import { linkDocument } from "@/lib/appwrite/data-actions"

type Doc = { $id: string; name: string }

/**
 * Attach a document to a project or client.
 *
 * document_links stores one row per attachment, so the same file can hang off
 * several records without duplicating the upload.
 */
export function DocumentLinkDialog({ doc, onClose }: { doc: Doc | null; onClose: () => void }) {
  const { projects } = useProjects()
  const { clients } = useClients()
  const [kind, setKind] = useState<"project" | "client">("project")
  const [targetId, setTargetId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [linkedTo, setLinkedTo] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const options = kind === "project"
    ? projects.map(project => ({ id: project.$id, name: project.name }))
    : clients.map(client => ({ id: client.$id, name: client.name }))

  function link() {
    if (!doc || !targetId) return setError("Choose what to attach this document to.")
    setError(null)
    startTransition(async () => {
      try {
        await linkDocument(doc.$id, kind, targetId)
        setLinkedTo(options.find(option => option.id === targetId)?.name ?? "the record")
        setTargetId("")
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Could not attach the document.")
      }
    })
  }

  return (
    <Dialog open={!!doc} onOpenChange={open => { if (!open) { setLinkedTo(null); setError(null); onClose() } }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Attach {doc?.name}</DialogTitle>
          <DialogDescription>The document stays in one place and appears on the record you pick.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {linkedTo && <p role="status" className="text-sm">Attached to {linkedTo}.</p>}
          <div className="space-y-1">
            <Label htmlFor="document-link-kind">Attach to</Label>
            <Select value={kind} onValueChange={value => { setKind(value as "project" | "client"); setTargetId("") }}>
              <SelectTrigger id="document-link-kind"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="project">Project</SelectItem>
                <SelectItem value="client">Client</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="document-link-target">{kind === "project" ? "Project" : "Client"}</Label>
            <Select value={targetId} onValueChange={setTargetId}>
              <SelectTrigger id="document-link-target"><SelectValue placeholder="Choose one" /></SelectTrigger>
              <SelectContent>
                {options.length === 0 ? (
                  <SelectItem value="none" isDisabled>Nothing to attach to yet</SelectItem>
                ) : options.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={link} disabled={isPending || !targetId}>{isPending ? "Attaching…" : "Attach"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
