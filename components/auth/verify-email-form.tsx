"use client"

import { useState } from "react"
import Link from "next/link"
import { verifyEmail } from "@/lib/appwrite/auth-actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { AuthErrorBanner } from "./auth-error-banner"

export function VerifyEmailForm({ userId, secret }: { userId: string; secret: string }) {
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [pending, setPending] = useState(false)

  async function onVerify() {
    setPending(true)
    setError(null)
    try {
      const result = await verifyEmail(userId, secret)
      if (result.success) {
        setDone(true)
      } else {
        setError(result.error ?? "That verification link has expired or was already used.")
      }
    } catch {
      setError("We could not verify your email. Please try again.")
    } finally {
      setPending(false)
    }
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Verify your email</h1>
      </CardHeader>
      <CardContent className="space-y-4">
        <AuthErrorBanner error={error} />
        {done ? (
          <>
            <p className="text-muted-foreground">Your email is verified.</p>
            <Link href="/login" className="text-primary underline underline-offset-4">Continue to sign in</Link>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">Confirm this email address belongs to you. You must be signed in as that account in this browser for the link to work.</p>
            <Button type="button" onClick={() => void onVerify()} disabled={pending || !userId || !secret} className="w-full">
              {pending ? "Verifying..." : "Verify email"}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
