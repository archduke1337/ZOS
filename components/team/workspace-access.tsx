"use client"

import { useState } from "react"
import { assignUserRole, addClientUser } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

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
    } catch {
      setMessage("Access could not be saved. Check the account ID, existing access and your permissions.")
    } finally {
      setPending(false)
    }
  }
  return <section className="my-8 border-t pt-6">
    <h2 className="text-2xl">Workspace access</h2>
    <p className="my-3 text-sm">Ask the account holder for the ID on their access page.</p>
    <form onSubmit={submit} className="grid max-w-3xl items-end gap-4 sm:grid-cols-2">
      <label>Account ID<Input name="account" required maxLength={36} /></label>
      <label>Access type<select className="block w-full border bg-background p-2" value={kind} onChange={e => { setKind(e.target.value); setMessage("") }}>
        <option value="staff">Staff</option><option value="client">Client portal</option>
      </select></label>
      <label>{kind === "staff" ? "Staff role" : "Client"}<select key={kind} className="block w-full border bg-background p-2" name="target" required defaultValue="">
        <option value="" disabled>Choose {kind === "staff" ? "a role" : "a client"}</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
      </select></label>
      <Button type="submit" disabled={pending || !options.length}>{pending ? "Saving…" : "Save access"}</Button>
    </form>
    <p role="status" className="mt-3 text-sm">{message}</p>
  </section>
}
