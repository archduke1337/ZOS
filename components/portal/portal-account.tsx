"use client"

import { useState, useTransition } from "react"
import { PageHeading } from "@/components/ui/page-heading"
import { PortalLayout } from "./portal-layout"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/lib/appwrite/auth-actions"

export function PortalAccount({ name, email }: { name?: string; email?: string }) {
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    if (data.get("newPassword") !== data.get("confirmPassword")) {
      setError("Both passwords must match.")
      return
    }
    setError(null)
    setSaved(false)
    startTransition(async () => {
      const result = await updatePassword(data)
      if (result.success) {
        setSaved(true)
        form.reset()
      } else {
        setError(result.error ?? "Unable to update your password.")
      }
    })
  }

  return (
    <PortalLayout>
      <div className="space-y-6">
        <PageHeading title="Account" description="Your sign-in details for this portal." />

        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Signed in as</CardTitle>
            <CardDescription>{name ? `${name} · ${email}` : email}</CardDescription>
          </CardHeader>
        </Card>

        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>Use at least 8 characters. You stay signed in after changing it.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              {saved && <p role="status" className="text-sm">Your password has been updated.</p>}
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Current password</Label>
                <Input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">New password</Label>
                <Input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirm new password</Label>
                <Input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
              </div>
              <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Update password"}</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </PortalLayout>
  )
}
