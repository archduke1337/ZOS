import { validInviteToken } from "@/lib/workspaces/invite-token"
import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { signInConfigurationIssues } from "@/lib/auth/sign-in-status"
import { workspaceDestination } from "@/lib/auth/guards"
import { LoginForm } from "@/components/auth/login-form"
import { redirect } from "next/navigation"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ createOrganization?: string; invite?: string; redirect?: string }> }) {
  const slot = await currentSlot()
  if (slot) await requireWorkspacePage()
  const params = await searchParams
  const invitation = validInviteToken(params.invite) ? params.invite : undefined
  const destination = await workspaceDestination()
  if (invitation && destination !== "/login") redirect(`/invite?token=${invitation}`)
  if (destination !== "/login") redirect(destination)
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && params.createOrganization === "1"
  const signInIssues = signInConfigurationIssues()
  return (
    <LoginForm signInIssues={signInIssues} invitation={invitation} createOrganization={createOrganization} redirectPath={params.redirect} />
  )
}
