import type { ReactNode } from "react"

/** Destructive alert banner shared by the auth forms. */
export function AuthErrorBanner({ error, children }: { error: string | null; children?: ReactNode }) {
  if (!error) return null
  return (
    <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
      {error}
      {children}
    </div>
  )
}
