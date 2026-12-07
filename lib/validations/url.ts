export function isSafeHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "http:" || url.protocol === "https:"
  } catch {
    return false
  }
}

/**
 * Resolve a post-authentication destination from an untrusted query parameter.
 *
 * Only same-origin absolute paths are allowed. Protocol-relative (`//evil.com`)
 * and backslash variants are rejected before parsing, and the auth screens
 * themselves are excluded so a stale parameter cannot loop the user back to a
 * form they just completed.
 */
export function safeRedirectPath(value: string | undefined | null, origin: string, fallback: string) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback
  try {
    const url = new URL(value, origin)
    if (url.origin !== origin) return fallback
    if (url.pathname === "/login" || url.pathname === "/signup") return fallback
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return fallback
  }
}
