import { AccountPage } from "@/components/auth/account-page"
import { PageHeading } from "@/components/ui/page-heading"
import Link from "next/link"
import { currentSlot } from "@/lib/workspaces/current"
import { requireUser } from "@/lib/auth/guards"
import { redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { signOut } from "@/lib/appwrite/auth-actions"
import { workspaceHasAdministrator } from "@/lib/appwrite/data-actions"
import { Button } from "@/components/ui/button"

export default async function AccessPage() {
  const destination = await workspaceDestination()
  if (destination !== "/access") redirect(destination)
  const user = await requireUser().catch(() => null)
  if (!user) redirect("/login")
  const hasAdministrator = await workspaceHasAdministrator()
  let canCreateWorkspace = false
  if (process.env.ZOS_WORKSPACE_DOMAIN) {
    try {
      canCreateWorkspace = !(await currentSlot())
    } catch {
      canCreateWorkspace = false
    }
  }
  return (
    <AccountPage><section className="w-full max-w-lg space-y-6">
      <PageHeading title="Workspace access" />
      {hasAdministrator ? (
        <p>Ask your agency administrator for an invitation, or share your account ID below so they can grant access.</p>
      ) : (
        <div className="space-y-3 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
          <p className="font-medium text-warning">This workspace has no administrator yet.</p>
          <p className="text-muted-foreground">
            The first owner is created from a terminal, once, with the deployment&rsquo;s Appwrite key:
          </p>
          <code className="block select-all rounded bg-background px-3 py-2 font-mono text-xs">npm run create-owner -- --email {user.email}</code>
          <p className="text-muted-foreground">
            That creates (or reuses) the account, grants it full access and prints the sign-in address. Everybody else joins through an invitation from the Team page.
          </p>
        </div>
      )}
      <p>Your account ID <code className="select-all">{user.$id}</code></p>
      {canCreateWorkspace && (
        <Button asChild variant="outline"><Link href="/organizations/new">Create an agency workspace</Link></Button>
      )}
      <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
    </section></AccountPage>
  )
}
