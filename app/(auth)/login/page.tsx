import { validInviteToken } from "@/lib/workspaces/invite-token"
import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { appwriteConfig } from "@/lib/appwrite/config"
import { LoginForm } from "@/components/auth/login-form"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ createOrganization?: string; invite?: string }> }) {
  const slot = await currentSlot()
  if (slot) await requireWorkspacePage()
  const params = await searchParams
  const invitation = validInviteToken(params.invite) ? params.invite : undefined
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && params.createOrganization === "1"
  const signInAvailable = !!(appwriteConfig.endpoint && appwriteConfig.projectId && process.env.APPWRITE_API_KEY)
  return (
    <LoginForm signInAvailable={signInAvailable} invitation={invitation} createOrganization={createOrganization} />
  )
}
