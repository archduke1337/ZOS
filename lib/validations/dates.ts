import { z } from "zod"

// Appwrite `datetime` columns accept a bare date (`YYYY-MM-DD`) and full ISO
// datetimes. Forms send both shapes, so validation accepts both — but a
// rollover date such as 2026-02-30 must not slip through: `Date.parse`
// happily turns it into March, and the value would then fail (or worse,
// silently shift) at the database.
const DATE_TIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/

export function isValidDateTime(value: string): boolean {
  const match = DATE_TIME_PATTERN.exec(value)
  if (!match) return false
  const [, year, month, day, hour, minute, second] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  if (date.getUTCFullYear() !== Number(year) || date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
    return false
  }
  if (hour !== undefined && (Number(hour) > 23 || Number(minute) > 59 || (second !== undefined && Number(second) > 59))) {
    return false
  }
  return true
}

export const dateTimeSchema = z.string().refine(isValidDateTime, "Must be a valid date")

/** Optional datetime fields: an empty string means "not set" in the forms. */
export const optionalDateTimeSchema = z.union([z.literal(""), dateTimeSchema]).optional()
