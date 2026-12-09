"use client"

import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { signIn } from "@/lib/appwrite/auth-actions"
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
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  })
  const { error, submit } = useAuthSubmit(signIn, "Failed to sign in", () => {
    window.location.replace(postAuthDestination({ invitation, createOrganization, redirectPath, origin: window.location.origin, fallback: "/access" }))
  })

  async function onSubmit(data: LoginInput) {
    await submit(formData => {
      formData.append("email", data.email)
      formData.append("password", data.password)
    })
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Sign in</h1>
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
          <AuthSubmitButton pending={isSubmitting} disabled={!signInAvailable} label="Sign in" pendingLabel="Signing in..." />
        </form>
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
