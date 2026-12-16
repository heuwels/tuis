// Date helpers. The server stores dates as "yyyy-MM-dd" strings in local time,
// so the app compares strings and never converts to UTC.
import type { Task } from '@/api/types'

const pad = (n: number) => String(n).padStart(2, '0')

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseIsoDate(value: string): Date {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number)
  return new Date(y, (m ?? 1) - 1, d ?? 1)
}

export function addDays(value: string, days: number): string {
  const d = parseIsoDate(value)
  d.setDate(d.getDate() + days)
  return isoDate(d)
}

export const todayIso = (now: Date = new Date()) => isoDate(now)

export function daysBetween(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000)
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function shortDate(value: string): string {
  const d = parseIsoDate(value)
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
}

export function weekdayName(value: string): string {
  return WEEKDAYS_LONG[parseIsoDate(value).getDay()]
}

/** "Today", "Tomorrow", "Yesterday", "In 3 days", "5 days late" or a date. */
export function relativeDay(value: string, today: string = todayIso()): string {
  const diff = daysBetween(today, value)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  if (diff < 0) return diff >= -30 ? `${-diff} days late` : `Since ${shortDate(value)}`
  if (diff < 7) return `In ${diff} days`
  return shortDate(value)
}

// ---------------------------------------------------------------- Chores

export type ChoreBucket = 'overdue' | 'today' | 'week' | 'later' | 'daily' | 'asNeeded'

export const BUCKET_TITLES: Record<ChoreBucket, string> = {
  overdue: 'Late',
  today: 'Today',
  week: 'This week',
  later: 'Later',
  daily: 'Every day',
  asNeeded: 'When needed',
}

/** The same rules as the web dashboard. */
export function choreBucket(task: Task, today: string = todayIso()): ChoreBucket {
  const freq = task.frequency.toLowerCase()
  if (freq === 'daily') return 'daily'
  const due = task.nextDue || null
  if (!due || freq.includes('ad-hoc') || task.assignedDay?.toLowerCase() === 'as needed') return 'asNeeded'
  if (due < today) return 'overdue'
  if (due === today) return 'today'
  if (due < addDays(today, 7)) return 'week'
  return 'later'
}

export function groupChores(tasks: Task[], today: string = todayIso()): Record<ChoreBucket, Task[]> {
  const groups: Record<ChoreBucket, Task[]> = { overdue: [], today: [], week: [], later: [], daily: [], asNeeded: [] }
  for (const task of tasks) groups[choreBucket(task, today)].push(task)
  const byDue = (a: Task, b: Task) => (a.nextDue ?? '').localeCompare(b.nextDue ?? '') || a.name.localeCompare(b.name)
  for (const key of ['overdue', 'today', 'week', 'later'] as const) groups[key].sort(byDue)
  for (const key of ['daily', 'asNeeded'] as const) groups[key].sort((a, b) => a.area.localeCompare(b.area) || a.name.localeCompare(b.name))
  return groups
}

// ---------------------------------------------------------------- Meals

/** Seven days from the start date, as the web meal planner shows. */
export function weekFrom(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}
