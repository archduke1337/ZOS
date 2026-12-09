/**
 * Shared date helpers for the whole app.
 *
 * Local-day grouping (time logs, team capacity) needs the user's own
 * timezone: Appwrite stores datetimes in UTC, so grouping by UTC day puts a
 * log entered after 05:30 IST on the previous day. Display parsing has the
 * mirror problem: date-only strings (`2026-12-05`, exactly what
 * `<input type="date">` hands us) parsed by `new Date()` land on UTC
 * midnight, rendering as the 4th west of UTC — parse those at local noon.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** `YYYY-MM-DD` for the current local day. */
export function localToday(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** `YYYY-MM-DD` for a stored value, read in the local timezone. */
export function localDateKey(value: string | Date | null | undefined): string {
  if (!value) return ""
  if (typeof value === "string" && DATE_ONLY.test(value.trim())) return value.trim()
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return localToday(date)
}

/** UTC instant for the start or end of a local calendar day. */
export function localDayBoundary(day: string, endOfDay: boolean): string {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(
    year,
    month - 1,
    date,
    endOfDay ? 23 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 59 : 0,
    endOfDay ? 999 : 0,
  ).toISOString()
}

/** Parse a stored date/datetime for display; date-only values land at local noon. */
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

/** Long display date, e.g. "5 December 2026" (view-dialog detail rows). */
export function formatLongDate(value: string | Date | null | undefined): string {
  return formatDate(value, "en-IN", { year: "numeric", month: "long", day: "numeric" })
}

/** UTC `YYYY-MM-DD` for `now` — server-side day keys (overdue comparisons). */
export function utcTodayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/** Instant-based overdue check for due dates (invoice day logic lives in `isPastDue`). */
export function isOverdueDate(value: string | Date | null | undefined, now = new Date()): boolean {
  const date = parseDateValue(value)
  return date ? date.getTime() < now.getTime() : false
}
