"use client"

import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"

/** Full-width submit button with spinner shared by the auth forms. */
export function AuthSubmitButton({ pending, disabled = false, label, pendingLabel }: {
  pending: boolean
  disabled?: boolean
  label: string
  pendingLabel: string
}) {
  return (
    <Button type="submit" className="w-full" disabled={pending || disabled}>
      {pending ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          {pendingLabel}
        </>
      ) : (
        label
      )}
    </Button>
  )
}
