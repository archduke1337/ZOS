import { AccountPage } from "@/components/auth/account-page"
import { PageHeading } from "@/components/ui/page-heading"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Button } from "@/components/ui/button"
import { AcceptInvitation } from "@/components/organizations/accept-invitation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { getSignupMode } from "@/lib/auth/signup-policy"
import { requireWorkspacePage } from "@/lib/workspaces/current"
import { validInviteToken } from "@/lib/workspaces/invite-token"

export default async function InvitationPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  if (!validInviteToken(token)) notFound()
  const { name } = await requireWorkspacePage()
  const user = await getLoggedInUser()
  return (
    <AccountPage><section className="w-full max-w-lg space-y-6">
      <PageHeading title={`Join ${name}`} />
      {user ? <AcceptInvitation token={token} email={user.email} /> : <>
        <p>Use the email address your administrator invited.</p>
        <div className="flex flex-wrap gap-3">
          <Button asChild><Link href={`/login?invite=${token}`}>Sign in</Link></Button>
          {getSignupMode() !== "closed" && <Button asChild variant="outline"><Link href={`/signup?invite=${token}`}>Create account</Link></Button>}
        </div>
      </>}
    </section></AccountPage>
  )
}
