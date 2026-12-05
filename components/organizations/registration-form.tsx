"use client"

import { useActionState } from "react"
import { registerOrganization } from "@/lib/workspaces/registration"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

export function RegistrationForm() {
  const [result, submit, pending] = useActionState(
    async (_previous: Awaited<ReturnType<typeof registerOrganization>> | null, form: FormData) => registerOrganization(form),
    null,
  )
  if (result && "url" in result) return <div className="space-y-4">
    <p>Your workspace is ready. Sign in with the account you used here. Share the workspace address with your team and clients.</p>
    <Button asChild><a href={result.url}>Open workspace</a></Button>
  </div>
  return <form action={submit} className="grid gap-4">
    <Label htmlFor="name">Organization name</Label>
    <Input id="name" name="name" required minLength={2} maxLength={100} autoComplete="organization" />
    {result && <p role="alert">{result.error}</p>}
    <Button type="submit" disabled={pending}>{pending ? "Creating workspace…" : "Create workspace"}</Button>
  </form>
}
