import { validInviteToken } from "@/lib/workspaces/invite-token"
import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { workspaceDestination } from "@/lib/auth/guards"
import { authHref } from "@/lib/auth/destination"
import { SignupForm } from "@/components/auth/signup-form"

import Link from "next/link"
import type { ReactNode } from "react"
import { connection } from "next/server"
import { getSignupMode, selfServeSignupAvailable } from "@/lib/auth/signup-policy"
import { findInvitationByToken } from "@/lib/workspaces/invite-store"
import { redirect } from "next/navigation"

function Notice({ title, body, href, action }: { title: string; body: ReactNode; href: string; action: string }) {
  return (
    <div className="w-full max-w-lg space-y-4">
      <h1 className="text-4xl">{title}</h1>
      <p>{body}</p>
      <Link className="underline" href={href}>{action}</Link>
    </div>
  )
}

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ createOrganization?: string; invite?: string; redirect?: string }> }) {
  const slot = await currentSlot()
  if (slot) await requireWorkspacePage()
  await connection()
  const params = await searchParams
  const invitation = validInviteToken(params.invite) ? params.invite : undefined
  const destination = await workspaceDestination()
  if (invitation && destination !== "/login") redirect(`/invite?token=${invitation}`)
  if (destination !== "/login") redirect(destination)
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && params.createOrganization === "1"
  const mode = getSignupMode()
  const signInLink = authHref("/login", { invitation, createOrganization, redirectPath: params.redirect })

  if (mode === "closed") {
    return <Notice title="Registration is closed" body="Contact your agency administrator for an account." href={signInLink} action="Sign in" />
  }

  // Without an invitation, a closed-shop deployment cannot accept the form, and
  // the server would reject every submission with "sign-up is not configured".
  if (!invitation && !selfServeSignupAvailable()) {
    return (
      <Notice
        title="Registration is by invitation"
        body="This workspace does not accept open sign-ups. Ask your agency administrator for an invitation link, or ask them to create your account."
        href={signInLink}
        action="Sign in"
      />
    )
  }

  const invitedEmail = invitation
    ? (await findInvitationByToken(invitation).catch(() => null))?.email
    : undefined

  return (
    <SignupForm invitation={invitation} invitedEmail={invitedEmail} createOrganization={createOrganization} inviteRequired={mode === "invite" && !invitation} redirectPath={params.redirect} />
  )
}
