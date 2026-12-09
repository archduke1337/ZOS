import type { ReactNode } from "react"
import { Label } from "@/components/ui/label"

/** Label + control + inline error wrapper shared by the auth forms. */
export function AuthField({ id, label, error, description, children }: {
  id: string
  label: string
  error?: string
  description?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {description && <p className="text-xs text-muted-foreground">{description}</p>}
    </div>
  )
}
