import { redirect } from "next/navigation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { getMyClient, getMyPortalTermsStatus } from "@/lib/appwrite/data-actions"
import { PortalLayout } from "@/components/portal/portal-layout"
import { TermsGate } from "@/components/legal/terms-gate"

export default async function PortalAccess({ children }: { children: React.ReactNode }) {
  if (!(await getLoggedInUser())) redirect("/login")
  let client: Awaited<ReturnType<typeof getMyClient>> = null
  try {
    client = await getMyClient()
  } catch {
    // DB/config failure: bounce through /access (which degrades to /login)
    // instead of throwing during layout render (#441).
    redirect("/access")
  }
  if (!client) redirect("/access")
  let termsAccepted = true
  try {
    termsAccepted = (await getMyPortalTermsStatus()).accepted
  } catch (error) {
    console.error("[portal] terms status check failed; allowing portal access", error)
  }
  if (!termsAccepted) return <TermsGate />
  return <PortalLayout>{children}</PortalLayout>
}
