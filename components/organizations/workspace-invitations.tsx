"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createWorkspaceInvite, revokeWorkspaceInvite } from "@/lib/workspaces/invite-actions"

type Option = { id: string; name: string }
type Invitation = { id: string; email: string; kind: string; expiresAt: string }

export function WorkspaceInvitations({ staffRole, clients, invitations }: {
  staffRole?: string
  clients: Option[]
  invitations: Invitation[]
}) {
  const [result, create, pending] = useActionState(async (_: { link?: string; error?: string }, form: FormData): Promise<{ link?: string; error?: string }> => {
    const [kind, targetId] = String(form.get("access")).split(":")
    try {
      const result = await createWorkspaceInvite({ email: form.get("email"), kind, targetId })
      return result.path
        ? { link: new URL(result.path, window.location.origin).href }
        : { error: result.error }
    } catch {
      return { error: "Couldn't create the invitation. Check your access and try again." }
    }
  }, {})
  return (
    <section className="my-8 space-y-4 border-t pt-6">
      <h2 className="text-2xl">Workspace invitations</h2>
      <p>Send a single-use invitation link to a staff member or client contact. Links expire in seven days.</p>
      <form action={create} className="grid max-w-3xl items-end gap-4 sm:grid-cols-3">
        <label>Email<Input type="email" name="email" autoComplete="off" required /></label>
        <label>Workspace access
          <select className="block w-full border bg-background p-2" name="access" defaultValue="" required>
            <option value="" disabled>Choose access</option>
            {staffRole && <option value={`staff:${staffRole}`}>Staff member</option>}
            {clients.map(client => <option key={client.id} value={`client:${client.id}`}>{client.name} · Client portal</option>)}
          </select>
        </label>
        <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create invitation"}</Button>
      </form>
      {result.error && <p role="alert">{result.error}</p>}
      {result.link && <label className="block space-y-2">Copy this link and send it to your invitee
        <Input readOnly value={result.link} onFocus={event => event.currentTarget.select()} />
      </label>}
      {invitations.length > 0 && <ul aria-label="Pending invitations" className="divide-y">
        {invitations.map(invite => <li key={invite.id} className="flex items-center justify-between gap-4 py-3">
          <span className="break-all">{invite.email} · {invite.kind === "staff" ? "Staff" : "Client portal"} · Expires {invite.expiresAt.slice(0, 10)}</span>
          <form action={revokeWorkspaceInvite.bind(null, invite.id)}><Button type="submit" variant="outline">Revoke</Button></form>
        </li>)}
      </ul>}
    </section>
  )
}
