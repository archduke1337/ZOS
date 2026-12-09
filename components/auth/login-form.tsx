"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { useState } from "react"
import { requestMagicLink, signIn, verifyMfaChallenge } from "@/lib/appwrite/auth-actions"
import { Button } from "@/components/ui/button"
import { loginSchema, type LoginInput } from "@/lib/validations/auth"
import { authHref, postAuthDestination } from "@/lib/auth/destination"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { AlertTriangle } from "lucide-react"
import { AuthErrorBanner } from "./auth-error-banner"
import { AuthField } from "./auth-field"
import { AuthSubmitButton } from "./auth-submit-button"
import { useAuthSubmit } from "./use-auth-submit"

export function LoginForm({ createOrganization, invitation, signInIssues, redirectPath }: { createOrganization: boolean; invitation?: string; signInIssues: string[]; redirectPath?: string }) {
  const signInAvailable = signInIssues.length === 0
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  })
  const [mfaFactor, setMfaFactor] = useState<string | null>(null)
  const [otp, setOtp] = useState("")
  const goToDestination = () => {
    window.location.replace(postAuthDestination({ invitation, createOrganization, redirectPath, origin: window.location.origin, fallback: "/access" }))
  }
  const { error, submit } = useAuthSubmit(signIn, "Failed to sign in", goToDestination, result => {
    if (result.mfaRequired) setMfaFactor(result.pendingFactor ?? "totp")
  })
  const { error: mfaError, submit: submitMfa } = useAuthSubmit(verifyMfaChallenge, "Verification failed", goToDestination)
  const [magicMode, setMagicMode] = useState(false)
  const [magicSent, setMagicSent] = useState(false)
  const { error: magicError, submit: submitMagicLink } = useAuthSubmit(requestMagicLink, "Could not send the sign-in link", () => setMagicSent(true))

  async function sendMagicLink() {
    await submitMagicLink(formData => {
      formData.append("email", getValues("email") ?? "")
    })
  }

  async function onSubmit(data: LoginInput) {
    await submit(formData => {
      formData.append("email", data.email)
      formData.append("password", data.password)
    })
  }

  async function onVerifyOtp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    await submitMfa(formData => {
      formData.append("otp", otp.trim())
    })
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">{mfaFactor ? "Two-factor verification" : "Sign in"}</h1>
      </CardHeader>
      <CardContent>
        {!signInAvailable && (
          <div className="mb-4 rounded-lg border border-warning/50 bg-warning/10 p-4 text-sm">
            <div className="flex items-start gap-2">
              <AlertTriangle className="h-5 w-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-medium text-warning">Sign-in unavailable</p>
                <p className="text-muted-foreground mt-1">
                  The server is missing {signInIssues.length === 1 ? "a required setting" : "required settings"}:
                </p>
                <ul className="mt-1 list-disc pl-5 font-mono text-xs text-muted-foreground">
                  {signInIssues.map((issue) => <li key={issue}>{issue}</li>)}
                </ul>
                <p className="mt-2 text-muted-foreground">
                  Add them to <code>.env.local</code> and restart the dev server — Next reads environment files at startup only.
                </p>
              </div>
            </div>
          </div>
        )}

        {mfaFactor ? (
          <form onSubmit={onVerifyOtp} className="space-y-4">
            <AuthErrorBanner error={mfaError} />
            <p className="text-sm text-muted-foreground">
              {mfaFactor === "recoveryCode"
                ? "Enter one of your recovery codes."
                : mfaFactor === "email"
                  ? "Enter the code sent to your email."
                  : "Enter the 6-digit code from your authenticator app."}
            </p>
            <AuthField id="otp" label={mfaFactor === "recoveryCode" ? "Recovery code" : "Verification code"}>
              <Input
                id="otp"
                inputMode={mfaFactor === "recoveryCode" ? "text" : "numeric"}
                autoComplete="one-time-code"
                placeholder={mfaFactor === "recoveryCode" ? "Recovery code" : "123456"}
                value={otp}
                onChange={event => setOtp(event.target.value)}
              />
            </AuthField>
            <Button type="submit" className="w-full" disabled={otp.trim().length < 6}>
              Verify and sign in
            </Button>
            <p className="text-center text-sm">
              <button type="button" className="text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm" onClick={() => setMfaFactor(null)}>
                Back to sign in
              </button>
            </p>
          </form>
        ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <AuthErrorBanner error={error} />
          <AuthField id="email" label="Email" error={errors.email?.message}>
            <Input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} />
          </AuthField>
          <AuthField id="password" label="Password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              {...register("password")}
            />
          </AuthField>
          <p className="text-right text-sm">
            <Link href={redirectPath ? `/forgot-password?redirect=${encodeURIComponent(redirectPath)}` : "/forgot-password"} className="text-muted-foreground hover:text-foreground hover:underline">
              Forgot password?
            </Link>
          </p>
          {magicMode ? (
            <div className="space-y-2">
              <AuthErrorBanner error={magicError} />
              {magicSent ? (
                <p role="status" className="rounded-md border border-primary/30 bg-primary/10 p-3 text-sm">
                  If this email has a client portal account, a sign-in link is on its way. It expires in 1 hour.
                </p>
              ) : (
                <>
                  <Button type="button" variant="outline" className="min-h-11 w-full" onClick={() => void sendMagicLink()} disabled={!signInAvailable}>
                    Email me a sign-in link
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Client portal accounts only. Enter your email above first.
                  </p>
                </>
              )}
              <p className="text-center text-sm">
                <button type="button" className="text-muted-foreground hover:text-foreground hover:underline" onClick={() => { setMagicMode(false); setMagicSent(false) }}>
                  Use password instead
                </button>
              </p>
            </div>
          ) : (
            <>
              <AuthSubmitButton pending={isSubmitting} disabled={!signInAvailable} label="Sign in" pendingLabel="Signing in..." />
              <p className="text-center text-sm">
                <button type="button" className="text-muted-foreground hover:text-foreground hover:underline" onClick={() => setMagicMode(true)}>
                  Email me a sign-in link instead
                </button>
              </p>
            </>
          )}
        </form>
        )}
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {"Don't have an account? "}
          <Link href={authHref("/signup", { invitation, createOrganization, redirectPath })} className="text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
