import { currentSlot, requireWorkspacePage } from "@/lib/workspaces/current"
import { connection } from "next/server"
import { headers } from "next/headers"
import { Home } from "@/components/marketing/home"
import { getSignupMode } from "@/lib/auth/signup-policy"

export default async function HomePage() {
  await connection()
  if (await currentSlot()) await requireWorkspacePage()
  const nonce = (await headers()).get("x-nonce") ?? undefined
  return <Home mode={getSignupMode()} canCreateOrganization={!!process.env.ZOS_WORKSPACE_DOMAIN && !(await currentSlot())} nonce={nonce} />
}
