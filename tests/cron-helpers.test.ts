import assert from "node:assert/strict"
import test from "node:test"
import { advanceNextDate, daysOverdueFor } from "../lib/cron/date-helpers"

test("daysOverdueFor counts whole UTC days in both directions", () => {
  assert.equal(daysOverdueFor("2026-12-01", "2026-12-05"), 4)
  assert.equal(daysOverdueFor("2026-12-05", "2026-12-05"), 0)
  assert.equal(daysOverdueFor("2026-12-10", "2026-12-05"), -5)
  assert.equal(daysOverdueFor("2026-12-01T23:59:00.000Z", "2026-12-02"), 1)
})

test("daysOverdueFor returns null for missing or malformed dates", () => {
  assert.equal(daysOverdueFor(null, "2026-12-05"), null)
  assert.equal(daysOverdueFor(undefined, "2026-12-05"), null)
  assert.equal(daysOverdueFor("", "2026-12-05"), null)
  assert.equal(daysOverdueFor("not-a-date", "2026-12-05"), null)
  assert.equal(daysOverdueFor("2026-12-01", "junk"), null)
})

test("advanceNextDate clamps the day to the target month's last day", () => {
  // Jan 31 + 1 month must land on Feb 28 (2026 is not a leap year), not Mar 3.
  assert.ok(advanceNextDate("2026-01-31T12:00:00.000Z", 1).startsWith("2026-02-28"))
  assert.ok(advanceNextDate("2026-01-31T12:00:00.000Z", 3).startsWith("2026-04-30"))
  assert.ok(advanceNextDate("2024-01-31T12:00:00.000Z", 1).startsWith("2024-02-29"))
})

test("advanceNextDate advances ordinary dates and rolls over the year", () => {
  assert.ok(advanceNextDate("2026-01-15T12:00:00.000Z", 1).startsWith("2026-02-15"))
  assert.ok(advanceNextDate("2026-12-15T12:00:00.000Z", 2).startsWith("2027-02-15"))
})

test("advanceNextDate falls back to one month for invalid intervals", () => {
  assert.ok(advanceNextDate("2026-01-15T12:00:00.000Z", 0).startsWith("2026-02-15"))
  assert.ok(advanceNextDate("2026-01-15T12:00:00.000Z", Number.NaN).startsWith("2026-02-15"))
  assert.ok(advanceNextDate("2026-01-15T12:00:00.000Z", -3).startsWith("2026-02-15"))
})
