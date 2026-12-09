"use client"

import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

import { useState, useTransition } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useProjects, useClients, useDocumentLinks } from "@/hooks/use-data"
import { linkDocument, unlinkDocument } from "@/lib/appwrite/data-actions"
import { relationId } from "@/lib/appwrite/activity-project"

type Doc = { $id: string; name: string }

/**
 * Attach a document to a project or client.
 *
 * document_links stores one row per attachment, so the same file can hang off
 * several records without duplicating the upload.
 */
export function DocumentLinkDialog({ doc, onClose }: { doc: Doc | null; onClose: () => void }) {
  const { projects, isLoading: projectsLoading } = useProjects()
  const { clients, isLoading: clientsLoading } = useClients()
  const [kind, setKind] = useState<"project" | "client">("project")
  const [targetId, setTargetId] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [linkedTo, setLinkedTo] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  const options = kind === "project"
    ? projects.map(project => ({ id: project.$id, name: project.name }))
    : clients.map(client => ({ id: client.$id, name: client.name }))

  const { links, isLoading: attachedLoading, mutate: mutateLinks } = useDocumentLinks(doc ? kind : undefined, doc ? (targetId || undefined) : undefined)
  const attached = links.map(link => ({ id: link.$id, documentId: relationId(link.document) ?? "" }))

  function detach(linkId: string) {
    startTransition(async () => {
      try {
        await unlinkDocument(linkId)
        void mutateLinks()
      } catch (cause) {
        if (!reloadOnceForStaleDeployment(cause)) setError(actionErrorMessage(cause, "Could not detach the document."))
      }
    })
  }

  function link() {
    if (!doc || !targetId) return setError("Choose what to attach this document to.")
    setError(null)
    startTransition(async () => {
      try {
        await linkDocument(doc.$id, kind, targetId)
        setLinkedTo(options.find(option => option.id === targetId)?.name ?? "the record")
        void mutateLinks()
      } catch (cause) {
        if (!reloadOnceForStaleDeployment(cause)) setError(actionErrorMessage(cause, "Could not attach the document."))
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
            <Select value={kind} onValueChange={value => { const next = value as "project" | "client"; setKind(next); setTargetId("") }}>
              <SelectTrigger id="document-link-kind"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="project">Project</SelectItem>
                <SelectItem value="client">Client</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="document-link-target">{kind === "project" ? "Project" : "Client"}</Label>
            <Select value={targetId} onValueChange={setTargetId} isDisabled={kind === "project" ? projectsLoading : clientsLoading}>
              <SelectTrigger id="document-link-target"><SelectValue placeholder={(kind === "project" ? projectsLoading : clientsLoading) ? "Loading…" : "Choose one"} /></SelectTrigger>
              <SelectContent>
                {(kind === "project" ? projectsLoading : clientsLoading) ? (
                  <SelectItem value="loading" isDisabled>Loading…</SelectItem>
                ) : options.length === 0 ? (
                  <SelectItem value="none" isDisabled>Nothing to attach to yet</SelectItem>
                ) : options.map(option => (
                  <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {targetId && (
            <div className="space-y-1 border-t pt-3">
              <Label className="text-xs text-muted-foreground">
                Documents attached to this {kind}
              </Label>
              {attachedLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : attached.length === 0 ? (
                <p className="text-sm text-muted-foreground">None yet.</p>
              ) : (
                <ul className="divide-y">
                  {attached.map(link => (
                    <li key={link.id} className="flex items-center justify-between gap-2 py-1 text-sm">
                      <span className="truncate">{link.documentId === doc?.$id ? `${doc?.name} (this file)` : "Linked document"}</span>
                      <Button size="sm" variant="ghost" disabled={isPending} onClick={() => detach(link.id)}>
                        Detach
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
          <Button onClick={link} disabled={isPending || !targetId}>{isPending ? "Attaching…" : "Attach"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
