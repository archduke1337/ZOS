"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { signIn } from "@/lib/appwrite/auth-actions"
import { loginSchema, type LoginInput } from "@/lib/validations/auth"
import { safeRedirectPath } from "@/lib/validations/url"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Loader2, AlertTriangle } from "lucide-react"

function nextDestination({ invitation, createOrganization, redirectPath, fallback }: {
  invitation?: string
  createOrganization: boolean
  redirectPath?: string
  fallback: string
}) {
  if (invitation) return `/invite?token=${invitation}`
  if (createOrganization) return "/organizations/new"
  return safeRedirectPath(redirectPath, window.location.origin, fallback)
}

function signupHref({ invitation, createOrganization, redirectPath }: { invitation?: string; createOrganization: boolean; redirectPath?: string }) {
  const params = new URLSearchParams()
  if (invitation) params.set("invite", invitation)
  else if (createOrganization) params.set("createOrganization", "1")
  if (redirectPath) params.set("redirect", redirectPath)
  const query = params.toString()
  return query ? `/signup?${query}` : "/signup"
}

export function LoginForm({ createOrganization, invitation, signInAvailable, redirectPath }: { createOrganization: boolean; invitation?: string; signInAvailable: boolean; redirectPath?: string }) {
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  })

  async function onSubmit(data: LoginInput) {
    setError(null)

    const formData = new FormData()
    formData.append("email", data.email)
    formData.append("password", data.password)

    const result = await signIn(formData)

    if (result.success) {
      window.location.replace(nextDestination({ invitation, createOrganization, redirectPath, fallback: "/access" }))
    } else {
      setError(result.error || "Failed to sign in")
    }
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
                <p className="text-muted-foreground mt-1">Contact your workspace administrator to configure sign-in.</p>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} />
            {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              placeholder="Enter your password"
              autoComplete="current-password"
              {...register("password")}
            />
            {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
          </div>
          <Button type="submit" className="w-full" disabled={isSubmitting || !signInAvailable}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {"Don't have an account? "}
          <Link href={signupHref({ invitation, createOrganization, redirectPath })} className="text-primary hover:underline">
            Create an account
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
