"use client"

import { useActionState, useState } from "react"
import { Button } from "@/components/ui/button"
import { SelectField } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createWorkspaceInvite, resendWorkspaceInvite, revokeWorkspaceInvite } from "@/lib/workspaces/invite-actions"
import { actionErrorMessage, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

type Option = { id: string; name: string }
type Invitation = { id: string; email: string; kind: string; expiresAt: string }

export function WorkspaceInvitations({ staffRole, clients, invitations }: {
  staffRole?: string
  clients: Option[]
  invitations: Invitation[]
}) {
  type State = { link?: string; error?: string; sentTo?: string; emailError?: string }
  const [result, create, pending] = useActionState(async (_: State, form: FormData): Promise<State> => {
    const [kind, targetId] = String(form.get("access")).split(":")
    const email = String(form.get("email"))
    try {
      const created = await createWorkspaceInvite({ email, kind, targetId })
      if ("error" in created) return { error: created.error }
      const link = new URL(created.path, window.location.origin).href
      return created.emailed ? { link, sentTo: email } : { link, emailError: created.emailError }
    } catch (error) {
      if (reloadOnceForStaleDeployment(error)) return {}
      return { error: actionErrorMessage(error, "Couldn't create the invitation. Check your access and try again.") }
    }
  }, {})

  const [resending, setResending] = useState<string | null>(null)
  const [resent, setResent] = useState<{ id: string; link?: string; sentTo?: string; error?: string } | null>(null)

  async function resend(id: string, email: string) {
    setResending(id)
    setResent(null)
    try {
      const result = await resendWorkspaceInvite(id)
      if ("error" in result) setResent({ id, error: result.error })
      else setResent({
        id,
        link: new URL(result.path, window.location.origin).href,
        sentTo: result.emailed ? email : undefined,
        error: result.emailed ? undefined : result.emailError,
      })
    } catch (error) {
      if (!reloadOnceForStaleDeployment(error)) setResent({ id, error: actionErrorMessage(error, "Couldn't resend the invitation.") })
    } finally {
      setResending(null)
    }
  }
  return (
    <section className="my-8 space-y-4 border-t pt-6">
      <h2 className="text-2xl">Workspace invitations</h2>
      <p>Send a single-use invitation link to a staff member or client contact. Links expire in seven days.</p>
      <form action={create} className="grid max-w-3xl items-end gap-4 sm:grid-cols-3">
        <div className="grid gap-2"><Label htmlFor="invite-email">Email</Label><Input id="invite-email" type="email" name="email" autoComplete="off" required /></div>
        <SelectField label="Workspace access" name="access" isRequired options={[
          ...(staffRole ? [{ value: `staff:${staffRole}`, label: "Staff member" }] : []),
          ...clients.map(client => ({ value: `client:${client.id}`, label: `${client.name} · Client portal` })),
        ]} />
        <Button type="submit" disabled={pending}>{pending ? "Creating…" : "Create invitation"}</Button>
      </form>
      {result.error && <p role="alert">{result.error}</p>}
      {result.sentTo && <p role="status">Invitation emailed to {result.sentTo}.</p>}
      {result.emailError && <p className="text-muted-foreground">Not emailed ({result.emailError}) — send this link yourself.</p>}
      {result.link && <div className="grid max-w-3xl gap-2"><Label htmlFor="invite-link">{result.sentTo ? "Invitation link" : "Copy this link and send it to your invitee"}</Label>
        <Input id="invite-link" readOnly value={result.link} onFocus={event => event.currentTarget.select()} />
      </div>}
      {invitations.length > 0 && <ul aria-label="Pending invitations" className="divide-y">
        {invitations.map(invite => <li key={invite.id} className="py-3">
          <div className="flex items-center justify-between gap-4">
            <span className="break-all">{invite.email} · {invite.kind === "staff" ? "Staff" : "Client portal"} · Expires {invite.expiresAt.slice(0, 10)}</span>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="ghost" disabled={resending === invite.id} onClick={() => resend(invite.id, invite.email)}>
                {resending === invite.id ? "Sending…" : "Resend"}
              </Button>
              <form action={revokeWorkspaceInvite.bind(null, invite.id)}><Button type="submit" variant="outline">Revoke</Button></form>
            </div>
          </div>
          {resent?.id === invite.id && (
            <div className="mt-2 space-y-2">
              {resent.sentTo && <p role="status">Invitation re-sent to {resent.sentTo}. The previous link no longer works.</p>}
              {resent.error && <p className="text-muted-foreground">Not emailed ({resent.error}) — send this link yourself.</p>}
              {resent.link && <Input readOnly value={resent.link} onFocus={event => event.currentTarget.select()} aria-label="New invitation link" />}
            </div>
          )}
        </li>)}
      </ul>}
    </section>
  )
}
