"use client"

import { Button } from "@/components/ui/button"

/**
 * Shown when a list/overview fetch fails. Without this, `useList`'s
 * error-to-[] degradation renders genuine failures as empty states
 * ("No projects yet") with no way to retry.
 */
export function DataLoadError({ message = "Could not load this data. Check your connection and try again.", onRetry }: {
  message?: string
  onRetry: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/10 p-6 text-center">
      <p className="text-sm">{message}</p>
      <Button type="button" size="sm" variant="outline" onClick={onRetry}>Try again</Button>
    </div>
  )
}
