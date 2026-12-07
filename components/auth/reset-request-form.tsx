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
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { CheckCircle2, Loader2 } from "lucide-react"

const schema = z.object({ email: emailSchema })
type FormValues = z.infer<typeof schema>

export function ResetRequestForm({ redirectPath }: { redirectPath?: string }) {
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({ resolver: zodResolver(schema) })

  async function onSubmit(data: FormValues) {
    setError(null)
    const formData = new FormData()
    formData.append("email", data.email)
    const result = await requestPasswordReset(formData)
    if (result.success) setSent(true)
    else setError(result.error ?? "We could not send the reset link.")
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
              {error && (
                <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                  {error}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register("email")} />
                {errors.email && <p className="text-sm text-destructive">{errors.email.message}</p>}
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Sending…</> : "Send reset link"}
              </Button>
            </form>
            <p className="text-center text-sm text-muted-foreground">
              <Link href={loginHref} className="text-primary hover:underline">Back to sign in</Link>
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}
