"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { completeMagicLogin, getPostLoginDestination, verifyMfaChallenge } from "@/lib/appwrite/auth-actions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { AuthErrorBanner } from "./auth-error-banner"
import { AuthField } from "./auth-field"
import { actionErrorMessage } from "@/lib/ui/action-error"

/**
 * Landing page for the emailed magic sign-in link. Completes the session
 * server-side, then routes by the same destination logic as password
 * sign-in. MFA-enrolled accounts continue into the OTP step here.
 */
export function MagicLogin({ tokenId, secret }: { tokenId: string; secret: string }) {
  const [error, setError] = useState<string | null>(null)
  const [needsOtp, setNeedsOtp] = useState(false)
  const [otp, setOtp] = useState("")
  const [started, setStarted] = useState(false)
  const [isPending, startTransition] = useTransition()

  // Deliberately NOT auto-completed on mount: requiring an explicit click
  // stops login-CSRF (a lured victim landing here cannot be silently
  // sessioned as the link owner) and link-scanner prefetch consumption.
  function beginSignIn() {
    if (started) return
    setStarted(true)
    startTransition(async () => {
      try {
        const result = await completeMagicLogin(tokenId, secret)
        if (result.success) {
          const destination = await getPostLoginDestination().catch(() => "/portal")
          window.location.replace(destination)
        } else if (result.mfaRequired) {
          setNeedsOtp(true)
        } else {
          setError(result.error ?? "That sign-in link has expired or was already used.")
        }
      } catch (cause) {
        setError(actionErrorMessage(cause, "We could not complete sign-in. Please request a new link."))
      }
    })
  }

  function verifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.append("otp", otp.trim())
        const result = await verifyMfaChallenge(formData)
        if (result.success) {
          const destination = await getPostLoginDestination().catch(() => "/portal")
          window.location.replace(destination)
        } else {
          setError(result.error ?? "That code is not valid.")
        }
      } catch (cause) {
        setError(actionErrorMessage(cause, "Verification failed. Please try again."))
      }
    })
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">{needsOtp ? "Two-factor verification" : "Confirm sign-in"}</h1>
      </CardHeader>
      <CardContent className="space-y-4">
        <AuthErrorBanner error={error} />
        {needsOtp ? (
          <form onSubmit={verifyOtp} className="space-y-4">
            <p className="text-sm text-muted-foreground">Enter the 6-digit code from your authenticator app to finish signing in.</p>
            <AuthField id="magic-otp" label="Verification code">
              <Input id="magic-otp" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={otp} onChange={event => setOtp(event.target.value)} />
            </AuthField>
            <Button type="submit" className="w-full" disabled={isPending || otp.trim().length < 6}>
              {isPending ? "Verifying..." : "Verify and sign in"}
            </Button>
          </form>
        ) : error ? (
          <>
            <p className="text-sm text-muted-foreground">Request a fresh link from the sign-in page and try again.</p>
            <Link href="/login" className="text-primary underline underline-offset-4">Go to sign in</Link>
          </>
        ) : started ? (
          <p role="status" className="text-sm text-muted-foreground">Completing your sign-in…</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">You followed a sign-in link from your email. Confirm to finish signing in to the client portal.</p>
            <Button type="button" className="w-full" onClick={beginSignIn} disabled={isPending}>
              Continue signing in
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}
