"use client"

import { useState, useTransition } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { updatePassword } from "@/lib/appwrite/auth-actions"

/**
 * The authenticated password-change form, shared by the staff profile and
 * the client portal account screens, which previously each implemented it
 * (one via react-hook-form, one via raw FormData). `updatePassword` revokes
 * other sessions server-side; this component stays signed in on this device.
 */
export function PasswordChangeForm({ idPrefix = "password", onSuccess }: {
  idPrefix?: string
  onSuccess?: () => void
}) {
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
        onSuccess?.()
      } else {
        setError(result.error ?? "Unable to update your password.")
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {saved && <p role="status" className="text-sm">Your password has been updated.</p>}
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-currentPassword`}>Current password</Label>
        <Input id={`${idPrefix}-currentPassword`} name="currentPassword" type="password" autoComplete="current-password" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-newPassword`}>New password</Label>
        <Input id={`${idPrefix}-newPassword`} name="newPassword" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-confirmPassword`}>Confirm new password</Label>
        <Input id={`${idPrefix}-confirmPassword`} name="confirmPassword" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <Button type="submit" disabled={isPending}>{isPending ? "Saving…" : "Update password"}</Button>
    </form>
  )
}
