import { SignupForm } from "@/components/auth/signup-form"

import Link from "next/link"
import { connection } from "next/server"
import { getSignupMode } from "@/lib/auth/signup-policy"

export default async function SignupPage() {
  await connection()
  const mode = getSignupMode()
  if (mode === "closed") return <main className="mx-auto max-w-lg space-y-6 p-8 py-24"><h1 className="text-4xl">Registration is closed</h1><p>Contact your agency administrator for an account.</p><Link className="underline" href="/login">Sign in</Link></main>
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <SignupForm inviteRequired={mode === "invite"} />
    </div>
  )
}
