"use client"

import { useState } from "react"
import { assignUserRole, addClientUser } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"
import { SelectField } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { actionErrorMessage } from "@/lib/ui/action-error"

type Option = { id: string; name: string }

export function WorkspaceAccess({ roles, clients }: { roles: Option[]; clients: Option[] }) {
  const [kind, setKind] = useState("staff")
  const [message, setMessage] = useState("")
  const [pending, setPending] = useState(false)
  const options = kind === "staff" ? roles : clients
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const id = String(data.get("account")).trim()
    const target = String(data.get("target"))
    setMessage("")
    setPending(true)
    try {
      if (kind === "staff") await assignUserRole(id, target)
      else await addClientUser(target, id)
      setMessage("Access saved. The account holder can now refresh their workspace.")
    } catch (error) {
      setMessage(actionErrorMessage(error, "Access could not be saved. Check the email or account ID, existing access and your permissions."))
    } finally {
      setPending(false)
    }
  }
  return <section className="my-8 border-t pt-6">
    <h2 className="text-2xl">Workspace access</h2>
    <p className="my-3 text-sm">Enter the account holder&apos;s email, or the ID on their access page. Invitations grant staff member access; administrator roles are assigned here.</p>
    <form onSubmit={submit} className="grid max-w-3xl items-end gap-4 sm:grid-cols-2">
      <div className="grid gap-2"><Label htmlFor="access-account">Account email or ID</Label><Input id="access-account" name="account" required maxLength={254} /></div>
      <SelectField label="Access type" value={kind} onValueChange={value => { setKind(value); setMessage("") }}
        options={[{ value: "staff", label: "Staff" }, { value: "client", label: "Client portal" }]} />
      <SelectField key={kind} label={kind === "staff" ? "Staff role" : "Client"} name="target" isRequired
        options={options.map(option => ({ value: option.id, label: option.name }))} />
      <Button type="submit" disabled={pending || !options.length}>{pending ? "Saving…" : "Save access"}</Button>
    </form>
    <p role="status" className="mt-3 text-sm">{message}</p>
  </section>
}
