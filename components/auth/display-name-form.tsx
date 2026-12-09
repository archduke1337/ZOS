"use client"

import { useEffect, useTransition, type ReactNode } from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { nameSchema } from "@/lib/validations/auth"
import { updateProfile } from "@/lib/appwrite/auth-actions"
import { useAuth } from "@/components/auth/auth-provider"
import { useToast } from "@/hooks/use-toast"
import { toastActionError } from "@/lib/ui/action-error"
import { AuthField } from "./auth-field"

const schema = z.object({ name: nameSchema })

/**
 * Display-name form shared by the staff profile and the client portal
 * account screens (previously RHF in one, raw state in the other).
 * `children` renders extra fields (e.g. the disabled email row) above the
 * submit button, inside the same form.
 */
export function DisplayNameForm({ initialName, label = "Display name", submitLabel = "Save name", successTitle = "Profile updated", successDescription, children }: {
  initialName?: string
  label?: string
  submitLabel?: string
  successTitle?: string
  successDescription?: string
  children?: ReactNode
}) {
  const { refresh } = useAuth()
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { name: initialName ?? "" },
  })

  useEffect(() => {
    if (initialName) form.reset({ name: initialName })
  }, [initialName, form])

  function onSubmit(data: z.infer<typeof schema>) {
    startTransition(async () => {
      try {
        const formData = new FormData()
        formData.append("name", data.name)
        const result = await updateProfile(formData)
        if (!result.success) throw new Error(result.error || "Failed to update profile")
      } catch (error) {
        toastActionError(toast, error, "Failed to update profile")
        return
      }
      toast({ title: successTitle, description: successDescription })
      void refresh()
    })
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
      <AuthField id="display-name" label={label} error={form.formState.errors.name?.message}>
        <Input id="display-name" placeholder="Enter your name" disabled={isPending} {...form.register("name")} />
      </AuthField>
      {children}
      <Button type="submit" disabled={isPending}>
        {isPending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Updating...
          </>
        ) : (
          submitLabel
        )}
      </Button>
    </form>
  )
}
