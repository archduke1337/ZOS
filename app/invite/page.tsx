import { AccountPage } from "@/components/auth/account-page"
import { PageHeading } from "@/components/ui/page-heading"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { workspaceDestination } from "@/lib/auth/guards"
import { Button } from "@/components/ui/button"
import { AcceptInvitation } from "@/components/organizations/accept-invitation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { getSignupMode } from "@/lib/auth/signup-policy"
import { requireWorkspacePage } from "@/lib/workspaces/current"
import { invitationState, validInviteToken } from "@/lib/workspaces/invite-token"
import { findInvitationByToken } from "@/lib/workspaces/invite-store"

export default async function InvitationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  if (!validInviteToken(token)) notFound()
  const { name } = await requireWorkspacePage()
  const user = await getLoggedInUser()
  const invite = await findInvitationByToken(token).catch(() => null)
  const state = invitationState(invite, user?.email ?? null)
  // Returning user with an already-used/expired link: send them to their
  // workspace instead of dead-ending on the unavailable notice.
  if (user && state !== "valid") {
    const destination = await workspaceDestination()
    if (destination !== "/access" && destination !== "/login") redirect(destination)
  }
  return (
    <AccountPage><section className="w-full max-w-lg space-y-6">
      <PageHeading title={`Join ${name}`} />
      {state === "unavailable" ? (
        <p className="text-muted-foreground">This invitation is no longer available — it may have expired or been revoked. Ask your administrator for a new invitation link.</p>
      ) : state === "email_mismatch" ? (
        <p className="text-muted-foreground">This invitation was sent to a different email address. Sign out and sign in with the invited email to accept it.</p>
      ) : user ? <AcceptInvitation token={token} email={user.email} /> : <>
        <p>Use the email address your administrator invited.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href={`/login?invite=${token}`}>Sign in</Link></Button>
          {getSignupMode() !== "closed" && <Button asChild variant="outline"><Link href={`/signup?invite=${token}`}>Create account</Link></Button>}
        </div>
      </>}
    </section></AccountPage>
  )
}
