// Pure logic for the Stats screen. No React Native here, so the unit tests can use it.
import type { RecentCompletion, StatsResponse } from '@/api/types'
import { addDays, parseIsoDate } from '@/lib/dates'

export interface DayCount {
  date: string // yyyy-MM-dd
  count: number
}

/** The server sends this many days before today in completionsByDay. */
export const HISTORY_DAYS = 30

/**
 * One entry for each day from `days` days ago to today. The server leaves out
 * days with no completions, and it groups by the raw completedAt text, so the
 * same date can come more than once.
 */
export function fillDays(byDay: StatsResponse['completionsByDay'], today: string, days = HISTORY_DAYS): DayCount[] {
  const counts = new Map<string, number>()
  for (const d of byDay) {
    const date = d.date.slice(0, 10)
    counts.set(date, (counts.get(date) ?? 0) + Number(d.count))
  }
  return Array.from({ length: days + 1 }, (_, i) => {
    const date = addDays(today, i - days)
    return { date, count: counts.get(date) ?? 0 }
  })
}

/** The running total of a series of days. */
export function runningTotal(days: DayCount[]): number[] {
  let total = 0
  return days.map((d) => (total += d.count))
}

/** A short label under a bar: the day of the month. */
export const dayLabel = (date: string) => String(parseIsoDate(date).getDate())

export function sortedAreas(byArea: StatsResponse['completionsByArea']) {
  return [...byArea].sort((a, b) => b.count - a.count || a.area.localeCompare(b.area))
}

export interface PersonCount {
  userId: number | null
  name: string
  count: number
}

/** Completions this week for each person, most first. Completions with no person go last. */
export function byPerson(recent: RecentCompletion[]): PersonCount[] {
  const map = new Map<string, PersonCount>()
  for (const r of recent) {
    const key = r.completedBy === null ? 'none' : String(r.completedBy)
    const entry = map.get(key) ?? { userId: r.completedBy, name: r.completedByName ?? 'Nobody', count: 0 }
    entry.count++
    map.set(key, entry)
  }
  return [...map.values()].sort((a, b) => (a.userId === null ? 1 : 0) - (b.userId === null ? 1 : 0) || b.count - a.count || a.name.localeCompare(b.name))
}

/** The best day in the series, or null when there are no completions. */
export function bestDay(days: DayCount[]): DayCount | null {
  return days.reduce<DayCount | null>((best, d) => (d.count > 0 && (!best || d.count > best.count) ? d : best), null)
}
