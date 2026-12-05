import { AccountPage } from "@/components/auth/account-page"
import { PageHeading } from "@/components/ui/page-heading"
import { connection } from "next/server"
import { notFound, redirect } from "next/navigation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { RegistrationForm } from "@/components/organizations/registration-form"
import { currentSlot } from "@/lib/workspaces/current"

export default async function RegisterOrganization() {
  await connection()
  if (!process.env.ZOS_WORKSPACE_DOMAIN || await currentSlot()) notFound()
  if (!(await getLoggedInUser())) redirect("/login?createOrganization=1")
  return <AccountPage><section className="w-full max-w-lg space-y-6">
    <PageHeading title="Create a workspace" />
    <p>You’ll be the workspace administrator. Invite staff and clients from the Team page.</p>
    <RegistrationForm />
  </section></AccountPage>
}
