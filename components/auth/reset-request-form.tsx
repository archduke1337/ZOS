"use client"

import { useState } from "react"
import Link from "next/link"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { requestPasswordReset } from "@/lib/appwrite/auth-actions"
import { emailSchema } from "@/lib/validations/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { CheckCircle2 } from "lucide-react"
import { AuthErrorBanner } from "./auth-error-banner"
import { AuthField } from "./auth-field"
import { AuthSubmitButton } from "./auth-submit-button"
import { useAuthSubmit } from "./use-auth-submit"

const schema = z.object({ email: emailSchema })
type FormValues = z.infer<typeof schema>

export function ResetRequestForm({ redirectPath }: { redirectPath?: string }) {
  const [sent, setSent] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const { error, submit } = useAuthSubmit(requestPasswordReset, "We could not send the reset link.", () => setSent(true))

  async function onSubmit(data: FormValues) {
    await submit(formData => { formData.append("email", data.email) })
  }

  const loginHref = redirectPath ? `/login?redirect=${encodeURIComponent(redirectPath)}` : "/login"

  return (
    <Card className="w-full max-w-md border bg-card">
      <CardHeader className="space-y-2">
        <h1 className="text-4xl font-normal">Reset password</h1>
      </CardHeader>
      <CardContent className="space-y-4">
        {sent ? (
          <>
            <div role="status" className="flex items-start gap-2 rounded-md border p-3 text-sm">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <p>If that address has an account, a reset link is on its way. It expires in one hour.</p>
            </div>
            <Button asChild variant="outline" className="w-full"><Link href={loginHref}>Back to sign in</Link></Button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              Enter the email address for your account. Staff and client portal accounts use the same form.
            </p>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <AuthErrorBanner error={error} />
              <AuthField id="email" label="Email" error={errors.email?.message}>
                <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />
              </AuthField>
              <AuthSubmitButton pending={isSubmitting} label="Send reset link" pendingLabel="Sending…" />
            </form>
            <p className="text-center text-sm text-muted-foreground">
              <Link href={loginHref} className="text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm">Back to sign in</Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
