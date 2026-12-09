"use client"

import { useEffect } from "react"
import { reloadOnceForStaleDeployment } from "@/lib/ui/action-error"

/**
 * Recovers stale tabs after a redeploy. Every deploy changes server-action
 * hashes, so a tab left open from an older bundle fails with
 * "Server Action … was not found on the server" — on clicks, and silently
 * on SWR polling. Three layers here:
 *  1. unhandled rejections / window errors (existing behaviour),
 *  2. a build-id watchdog: periodically (and on tab refocus) fetch the
 *     current page's HTML and reload if the served build differs from the
 *     build this tab loaded — catches staleness before the user clicks,
 *  3. `reloadOnceForStaleDeployment` rate-limits each distinct failure.
 */
function buildIdOf(html: string): string | null {
  return html.match(/\/_next\/static\/([^/]+)\//)?.[1] ?? null
}

function loadedBuildId(): string | null {
  for (const script of document.scripts) {
    const match = script.src.match(/\/_next\/static\/([^/]+)\//)
    if (match) return match[1]
  }
  return buildIdOf(document.documentElement.outerHTML)
}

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

    const initialBuildId = loadedBuildId()
    let checking = false
    async function checkForNewBuild() {
      if (checking || !initialBuildId) return
      checking = true
      try {
        const res = await fetch(window.location.href, { cache: "no-store", credentials: "same-origin" })
        if (!res.ok) return
        const served = buildIdOf(await res.text())
        if (!served || served === initialBuildId) return
        const guardKey = `zos-build-reload:${served}`
        if (window.sessionStorage.getItem(guardKey)) return
        window.sessionStorage.setItem(guardKey, "1")
        window.location.reload()
      } catch {
        // Offline/transient: the next tick or refocus retries.
      } finally {
        checking = false
      }
    }
    const interval = window.setInterval(checkForNewBuild, 60_000)
    function onVisible() {
      if (document.visibilityState === "visible") void checkForNewBuild()
    }
    document.addEventListener("visibilitychange", onVisible)
    window.addEventListener("focus", onVisible)

    return () => {
      window.removeEventListener("unhandledrejection", onRejection)
      window.removeEventListener("error", onError)
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisible)
      window.removeEventListener("focus", onVisible)
    }
  }, [])

  return null
}
