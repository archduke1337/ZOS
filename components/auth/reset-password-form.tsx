"use client"

import { useRouter } from "next/navigation"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { confirmPasswordReset } from "@/lib/appwrite/auth-actions"
import { passwordPairSchema } from "@/lib/validations/auth"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { AuthErrorBanner } from "./auth-error-banner"
import { AuthField } from "./auth-field"
import { AuthSubmitButton } from "./auth-submit-button"
import { useAuthSubmit } from "./use-auth-submit"

const schema = passwordPairSchema
type FormValues = z.infer<typeof schema>

export function ResetPasswordForm({ userId, secret }: { userId: string; secret: string }) {
  const router = useRouter()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { error, submit } = useAuthSubmit(confirmPasswordReset, "We could not reset your password.", () => router.replace("/login"))

  async function onSubmit(data: FormValues) {
    await submit(formData => {
      formData.append("userId", userId)
      formData.append("secret", secret)
      formData.append("password", data.password)
      formData.append("confirmPassword", data.confirmPassword)
    })
  }

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Choose a new password</h1>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <AuthErrorBanner error={error}>
            <span className="mt-2 block">
              <Link href="/forgot-password" className="underline">Request a new link</Link>
            </span>
          </AuthErrorBanner>
          <AuthField id="password" label="New password" error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="new-password" placeholder="At least 8 characters" {...register("password")} />
          </AuthField>
          <AuthField id="confirmPassword" label="Confirm password" error={errors.confirmPassword?.message}>
            <Input id="confirmPassword" type="password" autoComplete="new-password" {...register("confirmPassword")} />
          </AuthField>
          <AuthSubmitButton pending={isSubmitting} label="Save password" pendingLabel="Saving…" />
        </form>
      </CardContent>
    </Card>
  )
}
