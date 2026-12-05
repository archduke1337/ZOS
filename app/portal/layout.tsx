import { redirect } from "next/navigation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { getMyClient } from "@/lib/appwrite/data-actions"

export default async function PortalAccess({ children }: { children: React.ReactNode }) {
  if (!(await getLoggedInUser())) redirect("/login")
  if (!(await getMyClient())) redirect("/access")
  return children
}
