"use client"

import { useCallback, useRef, useState, type ReactNode } from "react"
import { SWRConfig } from "swr"
import { AlertTriangle, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { isMaskedServerError, isStaleDeploymentError, reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

/**
 * Surfaces data-loading failures that would otherwise look like empty data.
 *
 * Server actions now throw typed errors instead of returning `[]`, so SWR
 * receives an error and no data. Without this, every failed read rendered as
 * "nothing here yet". The banner is intentionally global and deduplicated:
 * polling failures must not produce a toast every 30 seconds.
 */

const GENERIC_MESSAGE =
  "We couldn't load the latest data. Check your connection and try again."
const DEDUPE_WINDOW_MS = 60_000

function readMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    // Next.js masks server action errors in production (#441); don't show it.
    if (isMaskedServerError(error)) return GENERIC_MESSAGE
    return error.message
  }
  return GENERIC_MESSAGE
}

export function DataErrorProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<string | null>(null)
  const lastReportAt = useRef(0)

  const report = useCallback((error: unknown) => {
    // SWR swallows stale-action failures internally, so the global
    // unhandledrejection listener never sees them: reload from here.
    if (isStaleDeploymentError(error) && reloadOnceForStaleDeployment(error)) return
    const now = Date.now()
    if (now - lastReportAt.current < DEDUPE_WINDOW_MS) return
    lastReportAt.current = now
    setMessage(readMessage(error))
  }, [])

  return (
    <>
      <SWRConfig value={{ onError: report }}>{children}</SWRConfig>
      {message && (
        <div
          role="alert"
          className="fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] items-start gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive shadow-lg backdrop-blur print:hidden"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="flex-1">{message}</p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:h-8 md:w-8"
            onClick={() => { setMessage(null); lastReportAt.current = 0 }}
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      )}
    </>
  )
}
