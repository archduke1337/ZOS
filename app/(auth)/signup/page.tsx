import { validInviteToken } from "@/lib/workspaces/invite-token"
import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { workspaceDestination } from "@/lib/auth/guards"
import { SignupForm } from "@/components/auth/signup-form"

import Link from "next/link"
import type { ReactNode } from "react"
import { connection } from "next/server"
import { getSignupMode, selfServeSignupAvailable } from "@/lib/auth/signup-policy"
import { redirect } from "next/navigation"

function loginHref({ invitation, createOrganization, redirectPath }: { invitation?: string; createOrganization: boolean; redirectPath?: string }) {
  const params = new URLSearchParams()
  if (invitation) params.set("invite", invitation)
  else if (createOrganization) params.set("createOrganization", "1")
  if (redirectPath) params.set("redirect", redirectPath)
  const query = params.toString()
  return query ? `/login?${query}` : "/login"
}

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
  const destination = await workspaceDestination()
  if (destination !== "/login") redirect(destination)
  const params = await searchParams
  const invitation = validInviteToken(params.invite) ? params.invite : undefined
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && params.createOrganization === "1"
  const mode = getSignupMode()
  const signInLink = loginHref({ invitation, createOrganization, redirectPath: params.redirect })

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

  return (
    <SignupForm invitation={invitation} createOrganization={createOrganization} inviteRequired={mode === "invite" && !invitation} redirectPath={params.redirect} />
  )
}
