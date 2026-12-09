"use client"

import { useEffect } from "react"
import { reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

/**
 * Recovers stale tabs after a redeploy: server-action calls from an old
 * bundle fail with "was not found on the server" (unhandled rejections and
 * errors outside toast handlers land here). Reloads once (rate-limited in
 * `reloadOnceForStaleDeployment`) to pick up the current bundle.
 */
export function DeploymentUpdateHandler() {
  useEffect(() => {
    function onRejection(event: PromiseRejectionEvent) {
      reloadOnceForStaleDeployment(event.reason)
    }
    function onError(event: ErrorEvent) {
      reloadOnceForStaleDeployment(event.error ?? event.message)
    }
    window.addEventListener("unhandledrejection", onRejection)
    window.addEventListener("error", onError)
    return () => {
      window.removeEventListener("unhandledrejection", onRejection)
      window.removeEventListener("error", onError)
    }
  }, [])

  return null
}
