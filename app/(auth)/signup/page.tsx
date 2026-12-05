import { validInviteToken } from "@/lib/workspaces/invite-token"
import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { SignupForm } from "@/components/auth/signup-form"

import Link from "next/link"
import { connection } from "next/server"
import { getSignupMode } from "@/lib/auth/signup-policy"

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ createOrganization?: string; invite?: string }> }) {
  const slot = await currentSlot()
  if (slot) await requireWorkspacePage()
  const params = await searchParams
  const invitation = validInviteToken(params.invite) ? params.invite : undefined
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && params.createOrganization === "1"
  await connection()
  const mode = getSignupMode()
  if (mode === "closed") return <main className="mx-auto max-w-lg space-y-6 p-8 py-24"><h1 className="text-4xl">Registration is closed</h1><p>Contact your agency administrator for an account.</p><Link className="underline" href={invitation ? `/login?invite=${invitation}` : createOrganization ? "/login?createOrganization=1" : "/login"}>Sign in</Link></main>
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <SignupForm invitation={invitation} createOrganization={createOrganization} inviteRequired={mode === "invite" && !invitation} />
    </div>
  )
}
