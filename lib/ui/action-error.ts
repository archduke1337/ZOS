/**
 * One way to turn a thrown server-action error into toast copy.
 *
 * Server actions throw `AppError` with precise, user-safe messages (e.g.
 * "Payment exceeds the remaining invoice balance."). Pages used to discard
 * those behind bare `catch {}` blocks and generic copy, so the rules built
 * server-side were invisible when they fired.
 */
/**
 * Production masks thrown server-action errors behind React #441
 * ("An error occurred in the Server Components render…"), so the precise
 * AppError message never reaches the browser. Never show that raw text:
 * callers pass a contextual fallback instead.
 */
export function isMaskedServerError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "")
  return /minified react error #441/i.test(message) || /server components render/i.test(message)
}

export function actionErrorMessage(error: unknown, fallback: string): string {
  if (isMaskedServerError(error)) return fallback
  if (isStaleDeploymentError(error)) {
    // Every inline toast site funnels through here; reloading centrally means
    // no handler can strand the user on a dead action hash.
    reloadOnceForStaleDeployment(error)
    return fallback
  }
  return error instanceof Error && error.message ? error.message : fallback
}

/**
 * After a redeploy, a tab opened under the old build calls server actions by
 * hashes the new server no longer has ("Server Action … was not found on the
 * server"). Reloading once picks up the new bundle; a sessionStorage
 * timestamp guards against reload loops if the action is genuinely gone.
 */
const RELOAD_KEY = "zos-stale-deployment-reload-at"

export function isStaleDeploymentError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "")
  return message.includes("was not found on the server") || message.includes("Failed to find Server Action")
}

/** Identity of a stale-action failure, so a *different* dead action can still reload. */
export function staleActionKey(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error ?? "")
  const hash = message.match(/"([0-9a-f]{16,})"/)?.[1]
  return hash ?? message.slice(0, 80)
}

export function reloadOnceForStaleDeployment(error: unknown): boolean {
  if (!isStaleDeploymentError(error) || typeof window === "undefined") return false
  const key = staleActionKey(error)
  try {
    const last = window.sessionStorage.getItem(RELOAD_KEY) ?? ""
    const [lastAt, lastKey] = last.split(":")
    if (lastKey === key && Date.now() - Number(lastAt ?? 0) < 60_000) return false
    window.sessionStorage.setItem(RELOAD_KEY, `${Date.now()}:${key}`)
  } catch {
    // Storage unavailable (private mode): fall through to a single reload.
  }
  window.location.reload()
  return true
}

type ToastInput = { title: string; description?: string; variant?: "destructive" }

/** `actionErrorMessage` plus the destructive error toast most handlers end with. */
export function toastActionError(toast: (input: ToastInput) => void, error: unknown, fallback: string, title = "Error") {
  if (reloadOnceForStaleDeployment(error)) return
  toast({ title, description: actionErrorMessage(error, fallback), variant: "destructive" })
}
