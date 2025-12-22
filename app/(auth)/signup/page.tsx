import { getLoggedInUser } from "@/lib/appwrite/server"
import { redirect } from "next/navigation"
import { SignupForm } from "@/components/auth/signup-form"

export default async function SignupPage() {
  const user = await getLoggedInUser()

  if (user) {
    redirect("/")
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <SignupForm />
    </div>
  )
}
