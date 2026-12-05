import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { connection } from "next/server"
import { Home } from "@/components/marketing/home"
import { getSignupMode } from "@/lib/auth/signup-policy"

export default async function HomePage() {
  await connection()
  if (await currentSlot()) await requireWorkspacePage()
  return <Home mode={getSignupMode()} canCreateOrganization={!!process.env.ZOS_WORKSPACE_DOMAIN && !(await currentSlot())} />
}
