"use client"

import { useActionState } from "react"
import { Button } from "@/components/ui/button"
import { acceptWorkspaceInvite } from "@/lib/workspaces/invite-actions"
import { signOut } from "@/lib/appwrite/auth-actions"

export function AcceptInvitation({ token, email }: { token: string; email: string }) {
  const [message, accept, pending] = useActionState(async () => {
    try {
      const result = await acceptWorkspaceInvite(token)
      if (result.error) return result.error
      window.location.replace("/access")
      return ""
    } catch {
      return "Unable to accept this invitation. Try signing in again."
    }
  }, "")
  return (
    <div className="space-y-4">
      <p>Signed in as {email}</p>
      <form action={accept}>
        <Button type="submit" disabled={pending}>{pending ? "Joining…" : "Accept invitation"}</Button>
      </form>
      {message && <p role="alert">{message}</p>}
      <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
    </div>
  )
}
