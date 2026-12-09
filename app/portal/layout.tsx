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
  let termsAccepted: boolean
  try {
    termsAccepted = (await getMyPortalTermsStatus()).accepted
  } catch (error) {
    // Fail closed: a consent gate that opens on error is no gate. Server
    // actions enforce acceptance independently, so this only governs the
    // shell — bounce like client-resolution failures above.
    console.error("[portal] terms status check failed; redirecting", error)
    redirect("/access")
  }
  if (!termsAccepted) return <TermsGate />
  return <PortalLayout>{children}</PortalLayout>
}
