import { redirect } from "next/navigation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { getMyClient } from "@/lib/appwrite/data-actions"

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
  return children
}
