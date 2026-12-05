import { connection } from "next/server"
import { notFound, redirect } from "next/navigation"
import { getLoggedInUser } from "@/lib/appwrite/server"
import { RegistrationForm } from "@/components/organizations/registration-form"
import { currentSlot } from "@/lib/workspaces/current"

export default async function RegisterOrganization() {
  await connection()
  if (!process.env.ZOS_WORKSPACE_DOMAIN || await currentSlot()) notFound()
  if (!(await getLoggedInUser())) redirect("/login?createOrganization=1")
  return <main className="mx-auto max-w-lg space-y-6 px-6 py-24">
    <h1 className="text-4xl">Create an agency workspace</h1>
    <p>You’ll be the first administrator. You can grant staff and client access from the Team page.</p>
    <RegistrationForm />
  </main>
}
