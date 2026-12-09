"use client"

import { Controller, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import Link from "next/link"
import { signUp } from "@/lib/appwrite/auth-actions"
import { signupSchema } from "@/lib/validations/auth"
import { authHref, postAuthDestination } from "@/lib/auth/destination"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { AuthErrorBanner } from "./auth-error-banner"
import { AuthField } from "./auth-field"
import { AuthSubmitButton } from "./auth-submit-button"
import { useAuthSubmit } from "./use-auth-submit"

const signupFormSchema = signupSchema.extend({
  agreeTerms: z.boolean().refine(value => value === true, "Please accept the terms to continue"),
})

type SignupFormInput = z.infer<typeof signupFormSchema>

export function SignupForm({ inviteRequired, createOrganization, invitation, invitedEmail, redirectPath }: { inviteRequired: boolean; createOrganization: boolean; invitation?: string; invitedEmail?: string; redirectPath?: string }) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormInput>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: { email: invitedEmail ?? "", agreeTerms: false },
  })
  const { error, submit } = useAuthSubmit(signUp, "Failed to create account", () => {
    window.location.replace(postAuthDestination({ invitation, createOrganization, redirectPath, origin: window.location.origin, fallback: "/access" }))
  })

  async function onSubmit(data: SignupFormInput) {
    await submit(formData => {
      formData.append("name", data.name)
      formData.append("email", data.email)
      formData.append("password", data.password)
      formData.append("inviteCode", data.inviteCode ?? "")
      formData.append("agreeTerms", data.agreeTerms ? "true" : "false")
      if (invitation) formData.set("workspaceInvite", invitation)
    })
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Create an account</h1>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <AuthErrorBanner error={error} />
          <AuthField id="name" label="Full Name" error={errors.name?.message}>
            <Input id="name" type="text" placeholder="John Doe" autoComplete="name" {...register("name")} />
          </AuthField>
          <AuthField id="email" label="Email" error={errors.email?.message} description={invitedEmail ? `Use the invited email address: ${invitedEmail}` : undefined}>
            <Input id="email" type="email" placeholder="you@example.com" autoComplete="email" {...register("email")} />
          </AuthField>
          <AuthField id="password" label="Password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              placeholder="Create a password (min 8 chars)"
              autoComplete="new-password"
              {...register("password")}
            />
          </AuthField>
          {inviteRequired && (
            <AuthField id="inviteCode" label="Invite code" error={errors.inviteCode?.message}>
              <Input
                id="inviteCode" required
                type="text"
                placeholder="Provided by your administrator"
                autoComplete="off"
                {...register("inviteCode")}
              />
            </AuthField>
          )}
          <div className="space-y-2">
            <div className="flex items-start gap-3">
              <Controller
                name="agreeTerms"
                control={control}
                render={({ field }) => (
                  <Checkbox
                    id="agreeTerms"
                    className="mt-0.5 shrink-0"
                    aria-label="I agree to the Terms of Service and Privacy Policy"
                    isSelected={field.value === true}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                  />
                )}
              />
              <p className="text-sm leading-relaxed">
                I agree to the{" "}
                <Link href="/terms" target="_blank" rel="noreferrer" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">
                  Terms of Service
                </Link>
                {" and "}
                <Link href="/privacy" target="_blank" rel="noreferrer" className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">
                  Privacy Policy
                </Link>
              </p>
            </div>
            {errors.agreeTerms?.message && <p className="text-sm text-destructive">{errors.agreeTerms.message}</p>}
          </div>
          <AuthSubmitButton pending={isSubmitting} label="Create account" pendingLabel="Creating account..." />
        </form>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href={authHref("/login", { invitation, createOrganization, redirectPath })} className="text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  )
}
