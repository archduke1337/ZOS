"use client"

import { PageHeading } from "@/components/ui/page-heading"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PasswordChangeForm } from "@/components/auth/password-change-form"
import { DisplayNameForm } from "@/components/auth/display-name-form"

export function PortalAccount({ name, email }: { name?: string; email?: string }) {
  return (
    <div className="space-y-6">
      <PageHeading title="Account" description="Your sign-in details for this portal." />

      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Display name</CardTitle>
          <CardDescription>{email}</CardDescription>
        </CardHeader>
        <CardContent>
          <DisplayNameForm initialName={name} successTitle="Name updated" />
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
  )
}
