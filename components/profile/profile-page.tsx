"use client"

import { initials } from "@/lib/ui/names"
import { humanizeStatus } from "@/lib/ui/status"
import { PageHeading } from "@/components/ui/page-heading"

import { useAuth } from "@/components/auth/auth-provider"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { ProfileSkeleton } from "@/components/dashboard/loading-skeleton"
import { PasswordChangeForm } from "@/components/auth/password-change-form"
import { MfaSettings } from "@/components/auth/mfa-settings"
import { DisplayNameForm } from "@/components/auth/display-name-form"
import { User, Mail, Lock, ShieldCheck, CheckCircle2 } from "lucide-react"

export function ProfilePage() {
  const { user, loading, refresh } = useAuth()
  const { toast } = useToast()

  if (loading) return <ProfileSkeleton />

  const currentRole = user?.role ?? null

  const userInitials = initials(user?.name)

  return (
    <div className="flex flex-col gap-6 p-6">
      <div>
        <PageHeading title="Profile" description="Account details and password settings." />
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader>
            <CardTitle>Account Overview</CardTitle>
            <CardDescription>Your account information</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4">
            <Avatar className="h-24 w-24">
              <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
                {userInitials}
              </AvatarFallback>
            </Avatar>
            <div className="text-center">
              <h3 className="font-semibold text-lg">{user?.name || "Loading..."}</h3>
              <p className="text-sm text-muted-foreground">{user?.email || "Loading email..."}</p>
            </div>
            <Separator />
            <div className="w-full space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">User ID</span>
                <Badge variant="secondary" className="font-mono text-xs">
                  {user?.$id.slice(0, 8)}...
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-muted-foreground">Status</span>
                <Badge variant="default" className="gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  Active
                </Badge>
              </div>
              {currentRole && (
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Role</span>
                  <Badge variant="outline">{humanizeStatus(currentRole)}</Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CardTitle className="flex items-center gap-2">
                    <User className="h-5 w-5" />
                    Profile Information
                  </CardTitle>
                </div>
              </div>
              <CardDescription>Update your personal information.</CardDescription>
            </CardHeader>
            <CardContent>
              <DisplayNameForm
                initialName={user?.name}
                label="Full Name"
                submitLabel="Update Profile"
                successDescription="Your profile has been updated successfully."
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="email" value={user?.email || ""} disabled className="pl-9" />
                  </div>
                  <p className="text-xs text-muted-foreground">Email cannot be changed</p>
                </div>
              </DisplayNameForm>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="h-5 w-5" />
                Change Password
              </CardTitle>
              <CardDescription>Update your password to keep your account secure</CardDescription>
            </CardHeader>
            <CardContent>
              <PasswordChangeForm idPrefix="profile-password" onSuccess={() => { void refresh(); toast({ title: "Password updated", description: "Your password has been changed successfully." }) }} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />
                Two-Factor Authentication
              </CardTitle>
              <CardDescription>Require an authenticator code in addition to your password</CardDescription>
            </CardHeader>
            <CardContent>
              <MfaSettings />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
