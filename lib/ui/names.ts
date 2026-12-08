/** Initials for avatar fallbacks: first letters of the first two words. */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return "?"
  return words.slice(0, 2).map(word => word[0]).join("").toUpperCase()
}
