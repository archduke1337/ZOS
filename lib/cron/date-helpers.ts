const DAY_MS = 86_400_000

function utcMidnightMs(dayKey: string | null | undefined): number | null {
  if (!dayKey) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dayKey.trim().slice(0, 10))
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/** Whole UTC days from due date to today (negative = not yet due). */
export function daysOverdueFor(dueDate: string | null | undefined, todayKey: string): number | null {
  const dueMs = utcMidnightMs(dueDate)
  const todayMs = utcMidnightMs(todayKey)
  if (dueMs === null || todayMs === null) return null
  return Math.round((todayMs - dueMs) / DAY_MS)
}

/** Day-clamped so Jan 31 + 1mo lands on the target month's last day, not Mar 3. */
export function advanceNextDate(nextDate: string, intervalMonths: number): string {
  const date = new Date(nextDate)
  const months = Number.isFinite(intervalMonths) && intervalMonths >= 1 ? Math.trunc(intervalMonths) : 1
  const day = date.getDate()
  date.setDate(1)
  date.setMonth(date.getMonth() + months)
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  date.setDate(Math.min(day, lastDay))
  return date.toISOString()
}
