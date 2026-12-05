import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { LoginForm } from "@/components/auth/login-form"

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ createOrganization?: string }> }) {
  const slot = await currentSlot()
  if (slot) await requireWorkspacePage()
  const createOrganization = !slot && !!process.env.ZOS_WORKSPACE_DOMAIN && (await searchParams).createOrganization === "1"
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <LoginForm createOrganization={createOrganization} />
    </div>
  )
}
