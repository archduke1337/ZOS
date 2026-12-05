import Link from "next/link"
import { currentSlot } from "@/lib/workspaces/current"
import { requireUser } from "@/lib/auth/guards"
import { redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { signOut } from "@/lib/appwrite/auth-actions"
import { Button } from "@/components/ui/button"

export default async function AccessPage() {
  const destination = await workspaceDestination()
  if (destination !== "/access") redirect(destination)
  const user = await requireUser()
  return (
    <main className="mx-auto max-w-xl space-y-6 px-6 py-24">
      <h1 className="text-4xl">Your account is ready</h1>
      <p>Ask your agency administrator to assign a staff role or link your account to a client. Refresh this page once they confirm access.</p>
      <p>Account ID <code className="select-all">{user.$id}</code></p>
      {process.env.ZOS_WORKSPACE_DOMAIN && !(await currentSlot()) && (
        <Button asChild variant="outline"><Link href="/organizations/new">Create an agency workspace</Link></Button>
      )}
      <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
    </main>
  )
}
