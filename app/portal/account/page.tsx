import { getLoggedInUser } from "@/lib/appwrite/server"
import { PortalAccount } from "@/components/portal/portal-account"

export default async function PortalAccountPage() {
  const user = await getLoggedInUser()
  return <PortalAccount name={user?.name} email={user?.email} />
}
