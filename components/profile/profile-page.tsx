"use client"

import { initials } from "@/lib/ui/names"
import { PageHeading } from "@/components/ui/page-heading"

import { useTransition, useEffect } from "react"
import { useAuth } from "@/components/auth/auth-provider"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { nameSchema } from "@/lib/validations"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { updateProfile } from "@/lib/appwrite/auth-actions"
import { PasswordChangeForm } from "@/components/auth/password-change-form"
import { User, Mail, Lock, Loader2, CheckCircle2 } from "lucide-react"

const profileSchema = z.object({
  name: nameSchema,
})

export function ProfilePage() {
  const { user, refresh } = useAuth()
  const { toast } = useToast()
  const [isPendingProfile, startProfileTransition] = useTransition()

  const currentRole = user?.role ?? null

  const profileForm = useForm<z.infer<typeof profileSchema>>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || "",
    },
  })

  // Update form when user data changes
  useEffect(() => {
    if (user?.name) {
      profileForm.reset({ name: user.name })
    }
  }, [user?.name, profileForm])

  const onProfileSubmit = (data: z.infer<typeof profileSchema>) => {
    startProfileTransition(async () => {
      try {
        const formData = new FormData()
        formData.append("name", data.name)
        const result = await updateProfile(formData)
        if (!result.success) {
          throw new Error(result.error)
        }
        await refresh()
        toast({
          title: "Profile updated",
          description: "Your profile has been updated successfully.",
        })
      } catch (error) {
        toast({
          variant: "destructive",
          title: "Error",
          description: error instanceof Error ? error.message : "Failed to update profile",
        })
      }
    })
  }

  const userInitials = user?.name ? initials(user.name) : "U"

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
                  <Badge variant="outline">{currentRole.replace(/_/g, " ")}</Badge>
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
              <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    placeholder="Enter your name"
                    {...profileForm.register("name")}
                    disabled={isPendingProfile}
                  />
                  {profileForm.formState.errors.name && (
                    <p className="text-sm text-destructive">{profileForm.formState.errors.name.message}</p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input id="email" value={user?.email || ""} disabled className="pl-9" />
                  </div>
                  <p className="text-xs text-muted-foreground">Email cannot be changed</p>
                </div>

                <Button type="submit" disabled={isPendingProfile}>
                  {isPendingProfile ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Updating...
                    </>
                  ) : (
                    "Update Profile"
                  )}
                </Button>
              </form>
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
        </div>
      </div>
    </div>
  )
}
