"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { CalendarDays, ChevronLeft, ChevronRight, List, RefreshCw } from "lucide-react"
import { getTimelineEvents } from "@/lib/appwrite/data-actions"
import { formatLongDate } from "@/lib/dates"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PageHeading } from "@/components/ui/page-heading"

type TimelineEvent = Awaited<ReturnType<typeof getTimelineEvents>>[number]
type TimelineEventKind = TimelineEvent["kind"]

const KIND_META: Record<TimelineEventKind, { label: string; dot: string }> = {
  milestone: { label: "Milestone", dot: "bg-chart-4" },
  task: { label: "Task", dot: "bg-chart-1" },
  invoice: { label: "Invoice due", dot: "bg-chart-3" },
  installment: { label: "Installment", dot: "bg-chart-2" },
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

function startOfTodayUtc(): Date {
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
}

function addDaysUtc(date: Date, days: number): Date {
  const next = new Date(date)
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10)
}

const KIND_HREF: Record<TimelineEventKind, (refId: string) => string> = {
  milestone: () => "/milestones",
  task: refId => `/tasks?task=${refId}`,
  invoice: refId => `/invoices?invoice=${refId}`,
  installment: () => "/budgets",
}

function EventRow({ event, showDate }: { event: TimelineEvent; showDate?: boolean }) {
  const meta = KIND_META[event.kind]
  return (
    <li className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dot}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <Link href={KIND_HREF[event.kind](event.refId)} className="block truncate rounded-sm text-sm font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {event.label}
        </Link>
        {showDate && <p className="text-xs text-muted-foreground">{formatLongDate(event.date)}</p>}
      </div>
      <Badge variant="outline" className="shrink-0">{meta.label}</Badge>
    </li>
  )
}

export function TimelinePage() {
  const today = startOfTodayUtc()
  const todayKey = dayKey(today)
  const [cursor, setCursor] = useState(() => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)))
  const [selectedDate, setSelectedDate] = useState(todayKey)
  const [mode, setMode] = useState<"calendar" | "list">("calendar")

  const firstOfMonth = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1))
  const gridStart = addDaysUtc(firstOfMonth, -firstOfMonth.getUTCDay())
  const gridEnd = addDaysUtc(gridStart, 42)
  const listEnd = addDaysUtc(today, 90)
  const rangeStart = (mode === "list" ? today : gridStart).toISOString()
  const rangeEnd = (mode === "list" ? listEnd : gridEnd).toISOString()

  // Keep previous data visible while a new range loads so the calendar
  // (and keyboard focus on its controls) is never unmounted mid-navigation.
  const { data: events, isLoading, error: isError, mutate } = useSWR<TimelineEvent[]>(
    ["timelineEvents", rangeStart, rangeEnd],
    () => getTimelineEvents(rangeStart, rangeEnd),
    { keepPreviousData: true },
  )
  const allEvents = events ?? []

  const eventsByDate = new Map<string, TimelineEvent[]>()
  for (const event of allEvents) {
    const rows = eventsByDate.get(event.date) ?? []
    rows.push(event)
    eventsByDate.set(event.date, rows)
  }
  const gridDays = Array.from({ length: 42 }, (_, index) => addDaysUtc(gridStart, index))
  const selectedEvents = eventsByDate.get(selectedDate) ?? []
  const upcomingEvents = allEvents.filter(event => event.date >= todayKey).slice(0, 30)
  const monthLabel = firstOfMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })

  const shiftMonth = (delta: number) => {
    setCursor(new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + delta, 1)))
  }
  const goToday = () => {
    const now = startOfTodayUtc()
    setCursor(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)))
    setSelectedDate(dayKey(now))
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <PageHeading title="Timeline" description="Milestones, tasks, invoice due dates, and installments." />
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant={mode === "calendar" ? "default" : "outline"} className="min-h-11" onClick={() => setMode("calendar")} aria-pressed={mode === "calendar"}>
            <CalendarDays className="mr-2 h-4 w-4" aria-hidden="true" /> Calendar
          </Button>
          <Button type="button" variant={mode === "list" ? "default" : "outline"} className="min-h-11" onClick={() => setMode("list")} aria-pressed={mode === "list"}>
            <List className="mr-2 h-4 w-4" aria-hidden="true" /> List
          </Button>
        </div>
      </div>

      {isError ? (
        <Card>
          <CardContent className="space-y-4 py-12 text-center">
            <p className="text-muted-foreground">Timeline events could not be loaded. Please try again.</p>
            <Button variant="outline" className="min-h-11" onClick={() => mutate()}>
              <RefreshCw className="mr-2 h-4 w-4" aria-hidden="true" /> Retry
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading timeline">
          <div className="h-11 animate-pulse rounded-lg bg-muted-bg" />
          <div className="h-80 animate-pulse rounded-lg bg-muted-bg" />
        </div>
      ) : mode === "list" ? (
        <Card>
          <CardHeader>
            <CardTitle>Upcoming</CardTitle>
            <CardDescription>Next {upcomingEvents.length} events from today</CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingEvents.length > 0 ? (
              <ul className="space-y-2">
                {upcomingEvents.map(event => (
                  <EventRow key={`${event.kind}-${event.refId}-${event.date}`} event={event} showDate />
                ))}
              </ul>
            ) : (
              <p className="py-8 text-center text-sm text-muted-foreground">Nothing due in the next 90 days.</p>
            )}
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle>{monthLabel}</CardTitle>
                  <CardDescription>Select a day to see its events</CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11" onClick={() => shiftMonth(-1)} aria-label="Previous month">
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="outline" className="min-h-11" onClick={goToday}>Today</Button>
                  <Button type="button" variant="outline" size="icon" className="min-h-11 min-w-11" onClick={() => shiftMonth(1)} aria-label="Next month">
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2">
                {Object.entries(KIND_META).map(([kind, meta]) => (
                  <span key={kind} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className={`h-2 w-2 rounded-full ${meta.dot}`} aria-hidden="true" /> {meta.label}
                  </span>
                ))}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-7 gap-1" role="grid" aria-label={monthLabel}>
                {WEEKDAYS.map(day => (
                  <div key={day} className="py-1 text-center text-xs font-medium text-muted-foreground">{day}</div>
                ))}
                {gridDays.map(day => {
                  const key = dayKey(day)
                  const dayEvents = eventsByDate.get(key) ?? []
                  const outsideMonth = day.getUTCMonth() !== firstOfMonth.getUTCMonth()
                  const isToday = key === todayKey
                  const isSelected = key === selectedDate
                  const kindCounts = new Map<string, number>()
                  for (const event of dayEvents) kindCounts.set(event.kind, (kindCounts.get(event.kind) ?? 0) + 1)
                  const kindSummary = [...kindCounts.entries()]
                    .map(([kind, count]) => `${KIND_META[kind as TimelineEventKind].label}${count > 1 ? ` ×${count}` : ""}`)
                    .join(", ")
                  return (
                    <button
                      key={key}
                      type="button"
                      id={`tl-day-${key}`}
                      onClick={() => setSelectedDate(key)}
                      aria-pressed={isSelected}
                      aria-label={`${formatLongDate(key)}${dayEvents.length ? `, ${dayEvents.length} event${dayEvents.length === 1 ? "" : "s"}: ${kindSummary}` : ""}`}
                      className={`flex min-h-11 flex-col items-center justify-center gap-1 rounded-lg border px-1 py-1.5 transition-colors ${isSelected ? "border-primary bg-primary text-primary-foreground" : "border-transparent hover:bg-muted-bg"} ${isToday && !isSelected ? "border-primary/50" : ""} ${outsideMonth ? "opacity-40" : ""}`}
                    >
                      <span className="text-xs font-medium leading-none">{day.getUTCDate()}</span>
                      <span className="flex h-2 items-center justify-center gap-0.5" aria-hidden="true">
                        {dayEvents.slice(0, 3).map(event => (
                          <span key={`${event.kind}-${event.refId}`} className={`h-1.5 w-1.5 rounded-full ${KIND_META[event.kind].dot}`} />
                        ))}
                        {dayEvents.length > 3 && <span className="text-[10px] leading-none">+{dayEvents.length - 3}</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">{formatLongDate(selectedDate)}</CardTitle>
              <CardDescription>{selectedEvents.length} event{selectedEvents.length === 1 ? "" : "s"}</CardDescription>
            </CardHeader>
            <CardContent>
              {selectedEvents.length > 0 ? (
                <ul className="space-y-2">
                  {selectedEvents.map(event => (
                    <EventRow key={`${event.kind}-${event.refId}`} event={event} />
                  ))}
                </ul>
              ) : (
                <p className="py-8 text-center text-sm text-muted-foreground">Nothing due on this day.</p>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
