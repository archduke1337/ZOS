"use client"

import { useState } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import Link from "next/link"
import { signUp } from "@/lib/appwrite/auth-actions"
import { signupSchema, type SignupInput } from "@/lib/validations/auth"
import { safeRedirectPath } from "@/lib/validations/url"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Loader2 } from "lucide-react"

function loginHref({ invitation, createOrganization, redirectPath }: { invitation?: string; createOrganization: boolean; redirectPath?: string }) {
  const params = new URLSearchParams()
  if (invitation) params.set("invite", invitation)
  else if (createOrganization) params.set("createOrganization", "1")
  if (redirectPath) params.set("redirect", redirectPath)
  const query = params.toString()
  return query ? `/login?${query}` : "/login"
}

export function SignupForm({ inviteRequired, createOrganization, invitation, redirectPath }: { inviteRequired: boolean; createOrganization: boolean; invitation?: string; redirectPath?: string }) {
  const [error, setError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
  })

  async function onSubmit(data: SignupInput) {
    setError(null)

    const formData = new FormData()
    formData.append("name", data.name)
    formData.append("email", data.email)
    formData.append("password", data.password)
    formData.append("inviteCode", data.inviteCode ?? "")

    if (invitation) formData.set("workspaceInvite", invitation)
    const result = await signUp(formData)

    if (result.success) {
      const fallback = invitation ? `/invite?token=${invitation}` : createOrganization ? "/organizations/new" : "/access"
      window.location.replace(invitation || createOrganization ? fallback : safeRedirectPath(redirectPath, window.location.origin, fallback))
    } else {
      setError(result.error || "Failed to create account")
    }
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Create an account</h1>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {error && (
            <div role="alert" className="rounded-md border p-3 text-sm">
              {error}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="name">Full Name</Label>
            <Input id="name" type="text" placeholder="John Doe" autoComplete="name" {...register("name")} />
            {errors.name && <p className="text-sm text-destructive">{errors.name.message}</p>}
          </div>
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
              placeholder="Create a password (min 8 chars)"
              autoComplete="new-password"
              {...register("password")}
            />
            {errors.password && <p className="text-sm text-destructive">{errors.password.message}</p>}
          </div>
          {inviteRequired && (
          <div className="space-y-2">
            <Label htmlFor="inviteCode">Invite code</Label>
            <Input
              id="inviteCode" required
              type="text"
              placeholder="Provided by your administrator"
              autoComplete="off"
              {...register("inviteCode")}
            />
            {errors.inviteCode && <p className="text-sm text-destructive">{errors.inviteCode.message}</p>}
          </div>
          )}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating account...
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href={loginHref({ invitation, createOrganization, redirectPath })} className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
