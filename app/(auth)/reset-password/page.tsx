import Link from "next/link"
import { connection } from "next/server"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ userId?: string; secret?: string }> }) {
  await connection()
  const { userId, secret } = await searchParams

  if (!userId || !secret) {
    return (
      <div className="w-full max-w-md space-y-4">
        <h1 className="text-3xl">This reset link is incomplete</h1>
        <p className="text-sm text-muted-foreground">
          Open the most recent link from the email, or request a new one.
        </p>
        <Link href="/forgot-password" className="underline">Request a new link</Link>
      </div>
    )
  }

  return <ResetPasswordForm userId={userId} secret={secret} />
}
