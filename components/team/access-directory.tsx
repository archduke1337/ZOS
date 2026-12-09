"use client"

import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

import { useState } from "react"
import { getWorkspaceAccessDirectory, removeClientUser, revokeWorkspaceStaff } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

type Directory = Awaited<ReturnType<typeof getWorkspaceAccessDirectory>>
type Entry = Directory["staff"][number] & { kind: "staff" | "client" }

const roleLabels: Record<string, string> = {
  super_admin: "Workspace owner",
  admin: "Administrator",
  member: "Staff member",
}

export function AccessDirectory({ staff, clients }: Pick<Directory, "staff" | "clients">) {
  const [selected, setSelected] = useState<Entry | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const [message, setMessage] = useState("")
  const entries: Entry[] = [
    ...staff.map(entry => ({ ...entry, kind: "staff" as const })),
    ...clients.map(entry => ({ ...entry, kind: "client" as const })),
  ]

  async function remove() {
    if (!selected || pending) return
    setError("")
    setPending(true)
    try {
      await (selected.kind === "staff" ? revokeWorkspaceStaff(selected.id) : removeClientUser(selected.id))
      setMessage(selected.kind === "staff" ? "Staff access removed." : "Client portal access removed.")
      setSelected(null)
    } catch (error) {
      if (!reloadOnceForStaleDeployment(error)) setError(actionErrorMessage(error, "Access could not be removed. Refresh the list and try again."))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="space-y-4 border-t pt-6">
      <h2 className="text-2xl">Current access</h2>
      <p className="text-sm text-muted-foreground">Staff and client accounts with access to this workspace.</p>
      {entries.length === 0 ? <p className="text-sm">No accounts have workspace access.</p> : (
        <Table aria-label="Accounts with workspace access">
          <TableHeader>
            <TableRow><TableHead isRowHeader>Account</TableHead><TableHead>Access</TableHead><TableHead>Actions</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {entries.map(entry => (
              <TableRow key={`${entry.kind}-${entry.id}`}>
                <TableCell>
                  <p className="font-medium">{entry.account?.name || entry.account?.email || "Account unavailable"}</p>
                  <p className="text-sm text-muted-foreground">{entry.account?.email || entry.userId}</p>
                </TableCell>
                <TableCell>{entry.kind === "staff" ? roleLabels[entry.access] ?? entry.access : `Client portal · ${entry.access}`}</TableCell>
                <TableCell>{entry.canRemove && (
                  <Button variant="outline" size="sm" onPress={() => {
                    setMessage("")
                    setError("")
                    setSelected(entry)
                  }}>Remove access</Button>
                )}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p role="status">{message}</p>
      <Dialog open={selected !== null} onOpenChange={open => { if (!open && !pending) setSelected(null) }}>
        {selected && (
          <DialogContent showCloseButton={!pending}>
            <DialogHeader>
              <DialogTitle>Remove {selected.kind === "staff" ? "staff" : "client portal"} access?</DialogTitle>
              <DialogDescription>{selected.account?.email || selected.userId} will lose this access to the workspace. Historical activity is retained.</DialogDescription>
            </DialogHeader>
            {error && <p role="alert">{error}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={pending} onPress={() => setSelected(null)}>Cancel</Button>
              <Button variant="destructive" disabled={pending} onPress={remove}>{pending ? "Removing…" : "Remove access"}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </section>
  )
}
