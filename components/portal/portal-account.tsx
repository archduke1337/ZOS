"use client"

import { useState, useTransition } from "react"
import { PageHeading } from "@/components/ui/page-heading"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PasswordChangeForm } from "@/components/auth/password-change-form"
import { useAuth } from "@/components/auth/auth-provider"
import { updateProfile } from "@/lib/appwrite/auth-actions"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { PortalLayout } from "./portal-layout"

export function PortalAccount({ name, email }: { name?: string; email?: string }) {
  const { refresh } = useAuth()
  const { toast } = useToast()
  const [displayName, setDisplayName] = useState(name ?? "")
  const [isPending, startTransition] = useTransition()

  function saveName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    startTransition(async () => {
      try {
        const result = await updateProfile(formData)
        if (!result.success) throw new Error(result.error ?? "Could not save your name.")
        await refresh()
        toast({ title: "Name updated" })
      } catch (error) {
        toast({ title: "Could not save your name", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" })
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
            <CardDescription>{email}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveName} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="portal-display-name">Display name</Label>
                <Input id="portal-display-name" name="name" required maxLength={100} value={displayName} onChange={event => setDisplayName(event.target.value)} />
              </div>
              <Button type="submit" size="sm" disabled={isPending}>{isPending ? "Saving…" : "Save name"}</Button>
            </form>
          </CardContent>
        </Card>

        <Card className="max-w-lg">
          <CardHeader>
            <CardTitle>Change password</CardTitle>
            <CardDescription>Use at least 8 characters. You stay signed in after changing it.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordChangeForm idPrefix="portal-password" />
          </CardContent>
        </Card>
      </div>
    </PortalLayout>
  )
}
