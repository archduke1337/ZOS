/**
 * Local-day helpers shared by the delivery and time-tracking screens.
 *
 * Appwrite stores `logDate` as an ISO date-time in UTC. Grouping or filtering by
 * calendar day in the user's own timezone needs the local day, not the UTC day,
 * or a log entered after 05:30 IST lands on the previous day.
 */

/** `YYYY-MM-DD` for the current local day. */
export function localToday(now = new Date()): string {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

/** `YYYY-MM-DD` for a stored value, read in the local timezone. */
export function localDateKey(value: string | null | undefined): string {
  if (!value) return ""
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = new Date(value)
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
