import { AccountPage } from "@/components/auth/account-page"
import { PageHeading } from "@/components/ui/page-heading"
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
    <AccountPage><section className="w-full max-w-lg space-y-6">
      <PageHeading title="Workspace access" />
      <p>Ask your agency administrator for an invitation or share your account ID so they can grant access.</p>
      <p>Account ID <code className="select-all">{user.$id}</code></p>
      {process.env.ZOS_WORKSPACE_DOMAIN && !(await currentSlot()) && (
        <Button asChild variant="outline"><Link href="/organizations/new">Create an agency workspace</Link></Button>
      )}
      <form action={signOut}><Button type="submit" variant="outline">Sign out</Button></form>
    </section></AccountPage>
  )
}
