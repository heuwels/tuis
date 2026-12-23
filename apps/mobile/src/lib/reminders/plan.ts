// Turn the facts from GET /api/households/:id/reminders into notifications
// for this device. Pure: the tests call it with a fixed "now".
import type { HouseDate, Upcoming } from '@/api/types'
import { addDays, daysBetween, isoDate, shortDate, weekdayName } from '@/lib/dates'

export interface ReminderPrefs {
  /** Reminders are on for this device. The person turns them on in Settings. */
  enabled: boolean
  mealPrep: boolean
  chores: boolean
  /** The time of the chore list each morning (HH:MM). */
  choreTime: string
  /** Only the chores of the person on this device, and the chores of no one. */
  choresMineOnly: boolean
  house: boolean
  /** Remind this many days before a house date. 0 is the day itself. */
  houseLeadDays: number[]
  houseTime: string
}

export const DEFAULT_PREFS: ReminderPrefs = {
  enabled: false,
  mealPrep: true,
  chores: true,
  choreTime: '07:30',
  choresMineOnly: true,
  house: true,
  houseLeadDays: [30, 7],
  houseTime: '09:00',
}

export interface PlannedNotification {
  id: string
  title: string
  body: string
  at: Date
  /** The screen that opens when the person taps the notification. */
  url: string
}

/** iOS keeps 64 scheduled notifications for each app. Keep some room. */
export const MAX_SCHEDULED = 60

/** A local date and time on this device. */
export function localTime(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  return new Date(y, m - 1, d, hh, mm, 0, 0)
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function list(names: string[], max = 4): string {
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} and ${names.length - max} more`
}

function houseUrl(h: HouseDate) {
  if (h.kind === 'recurring') return `/finance/recurring/${h.id.replace('cost-', '')}`
  return h.kind === 'appliance-warranty' ? '/appliances' : '/vehicles'
}

export function planNotifications(data: Upcoming, prefs: ReminderPrefs, userId: number | null, now: Date = new Date()): PlannedNotification[] {
  if (!prefs.enabled) return []
  const out: PlannedNotification[] = []

  if (prefs.mealPrep) {
    for (const p of data.mealPrep ?? []) {
      const day = p.at.slice(0, 10)
      const gap = daysBetween(day, p.mealDate)
      const when = gap === 0 ? 'today' : gap === 1 ? 'tomorrow' : `on ${weekdayName(p.mealDate)}`
      out.push({ id: `prep:${p.id}`, title: p.text, body: `For ${p.recipeName} ${when}.`, at: localTime(day, p.at.slice(11, 16)), url: `/recipes/${p.recipeId}` })
    }
  }

  if (prefs.chores && data.chores) {
    const mine = data.chores.filter((c) => !prefs.choresMineOnly || c.assignedTo === null || c.assignedTo === userId)
    for (let day = data.from; day <= data.to; day = addDays(day, 1)) {
      const due = mine.filter((c) => c.nextDue === day).map((c) => c.name)
      // The late chores go in the list for the first day only. The app makes
      // the list again each time it opens, so a later list has new facts.
      const late = day === data.from ? mine.filter((c) => c.nextDue < day).map((c) => c.name) : []
      const total = due.length + late.length
      if (total === 0) continue
      const parts = [late.length > 0 && `Late: ${list(late)}.`, due.length > 0 && `Today: ${list(due)}.`].filter(Boolean)
      out.push({ id: `chores:${day}`, title: `${plural(total, 'chore', 'chores')} for today`, body: parts.join(' '), at: localTime(day, prefs.choreTime), url: '/chores' })
    }
  }

  if (prefs.house) {
    for (const h of data.houseDates ?? []) {
      for (const lead of new Set(h.leadDays ?? prefs.houseLeadDays)) {
        const day = addDays(h.date, -lead)
        if (day < data.from || day > data.to) continue
        const body = lead === 0 ? 'Due today.' : lead === 1 ? 'Due tomorrow.' : `Due in ${lead} days, on ${shortDate(h.date)}.`
        out.push({ id: `house:${h.id}:${lead}`, title: h.title, body, at: localTime(day, prefs.houseTime), url: houseUrl(h) })
      }
    }
  }

  return out
    .filter((n) => n.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))
    .slice(0, MAX_SCHEDULED)
}

/** A short text that changes when the plan changes, so the app schedules again only then. */
export function planSignature(plan: PlannedNotification[]): string {
  return JSON.stringify(plan.map((n) => [n.id, n.at.getTime(), n.title, n.body, n.url]))
}

/** The date on this device. */
export const deviceToday = (now: Date = new Date()) => isoDate(now)
