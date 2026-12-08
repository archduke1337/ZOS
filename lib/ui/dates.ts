/**
 * Shared date display/parsing helpers.
 *
 * Date-only strings (`2026-12-05`, exactly what `<input type="date">` hands
 * us) must be parsed at local noon: `new Date("2026-12-05")` is midnight UTC,
 * which renders as the 4th in timezones west of UTC. Everything that displays
 * a stored date goes through here so the off-by-one cannot creep back.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

export function parseDateValue(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const trimmed = value.trim()
  if (!trimmed) return null
  const date = DATE_ONLY.test(trimmed) ? new Date(`${trimmed}T12:00:00`) : new Date(trimmed)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(
  value: string | Date | null | undefined,
  locale?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = parseDateValue(value)
  return date ? date.toLocaleDateString(locale, options) : "—"
}

export function formatDateTime(
  value: string | Date | null | undefined,
  locale?: string,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = parseDateValue(value)
  return date ? date.toLocaleString(locale, options) : "—"
}

/** Local calendar day as `YYYY-MM-DD` (for `<input type="date">` values). */
export function todayKey(now: Date = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** Local calendar-day key for a stored date/datetime, "" when unparseable. */
export function localDateKey(value: string | Date | null | undefined): string {
  if (typeof value === "string" && DATE_ONLY.test(value.trim())) return value.trim()
  const date = parseDateValue(value)
  return date ? todayKey(date) : ""
}
