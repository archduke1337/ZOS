"use client"

import { useEffect, useState } from "react"
import { reloadOnceForStaleDeployment } from "@/lib/ui/action-error"
import { Button } from "@/components/ui/button"

/**
 * Recovers stale tabs after a redeploy. Every deploy changes server-action
 * hashes, so a tab left open from an older bundle fails with
 * "Server Action … was not found on the server" — on clicks, and silently
 * on SWR polling. Layers:
 *  1. unhandled rejections / window errors → rate-limited reload (the tab
 *     is already broken; nothing unsaved can be salvaged through it),
 *  2. a build-id watchdog that *offers* a reload banner instead of forcing
 *     one — a forced reload mid-form destroys unsaved invoice/quote work,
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
  const [updateReady, setUpdateReady] = useState(false)
  const [dismissed, setDismissed] = useState(false)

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
        setUpdateReady(true)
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

  if (!updateReady || dismissed) return null

  return (
    <div role="status" className="fixed inset-x-0 bottom-0 z-[100] border-t bg-background/95 p-3 shadow-lg backdrop-blur print:hidden">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-3 text-sm">
        <p>A new version of ZOS is ready. Reload when you are done — unsaved form changes are not kept across a reload.</p>
        <Button type="button" size="sm" onClick={() => window.location.reload()}>Reload now</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setDismissed(true)}>Later</Button>
      </div>
    </div>
  )
}
