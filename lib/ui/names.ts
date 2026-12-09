/** Display name for an id in a list, with a caller-chosen fallback (server twin of `clientNameFor`). */
export function nameById<T extends { $id: string; name: string }>(list: T[], id: string | null | undefined, fallback = "Unknown"): string {
  return list.find(item => item.$id === id)?.name ?? fallback
}

/** Initials for avatar fallbacks: first letters of the first two words. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  return words.slice(0, 2).map(word => word[0]).join("").toUpperCase()
}
