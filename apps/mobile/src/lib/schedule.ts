// The timeline of the projects: when each project starts and ends, which
// projects set the finish date, and what they cost. The app has an exact copy
// of this file in apps/mobile/src/lib/schedule.ts. Change both files together.
//
// Dates are "yyyy-MM-dd". Durations are calendar days, with both ends counted.

export interface ScheduleInput {
  id: number
  title: string
  status: string
  budget: number | null
  targetDate: string | null
  /** The household does not want to start before this date. */
  startDate: string | null
  /** The duration that a person or Claude set. */
  durationDays: number | null
  /** The duration from the times of the steps. */
  estimatedDays: number | null
  /** The projects that must be done first. */
  dependsOn: number[]
  totals: { total: number; spent: number; unpriced: number }
}

export interface ScheduledProject {
  id: number
  title: string
  status: string
  start: string
  end: string
  days: number
  durationFrom: 'set' | 'steps' | 'default'
  /** The open projects that must be done first. */
  waitsFor: number[]
  /** A delay to this project delays the last finish date. */
  critical: boolean
  /** The start date that the household set, when an earlier project moves the start past it. */
  movedFrom: string | null
  targetDate: string | null
  /** The days between the target date and the end, or 0. */
  lateDays: number
  cost: number
  /** 'budget': no item has a price, so the budget stands in for the cost. */
  costFrom: 'items' | 'budget' | 'none'
  spent: number
  left: number
  unpriced: number
}

export interface Schedule {
  start: string | null
  end: string | null
  days: number
  /** In order of the start. A project comes after the projects that it waits for. */
  projects: ScheduledProject[]
  cost: number
  spent: number
  left: number
  unpriced: number
  /** The money still to spend, in the month that each project starts. */
  months: { month: string; cost: number }[]
}

const DAY = 86_400_000
const HOURS_PER_DAY = 8
const time = (date: string) => Date.parse(`${date}T00:00:00Z`)
const plusDays = (date: string, days: number) => new Date(time(date) + days * DAY).toISOString().slice(0, 10)
const between = (from: string, to: string) => Math.round((time(to) - time(from)) / DAY)
const latest = (...dates: (string | null)[]) => dates.reduce<string>((max, d) => (d !== null && d > max ? d : max), '')
const cents = (n: number) => Math.round(n * 100) / 100

export const isOpen = (status: string) => status !== 'done' && status !== 'cancelled'

const UNITS: [RegExp, number][] = [
  [/^m(in|ins|inute|inutes)?$/, 1 / 60],
  [/^h(r|rs|our|ours)?$/, 1],
  [/^d(ay|ays)?$/, HOURS_PER_DAY],
  [/^w(k|ks|eek|eeks)?$/, HOURS_PER_DAY * 7],
]

/** The working hours in a step time such as "2 h", "half a day" or "1-2 days". null when it is not clear. */
export function durationHours(text: string | null): number | null {
  if (!text) return null
  const t = text
    .toLowerCase()
    .replace(/\bhalf (an? )?/g, '0.5 ')
    .replace(/\b(a|an|one|full|whole|all) (?=(full |whole )?(min|hour|day|week))/g, '1 ')
    .replace(/\b1 (full|whole) /g, '1 ')
  let hours = 0
  let found = false
  // A range counts as its longer end.
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*([a-z]+)/g)) {
    const unit = UNITS.find(([pattern]) => pattern.test(m[3]))
    if (!unit) continue
    found = true
    hours += Number(m[2] ?? m[1]) * unit[1]
  }
  return found ? hours : null
}

/** The days for the steps of a project, at 8 hours a day. null when no step has a clear time. */
export function estimateDays(steps: { duration: string | null }[]): number | null {
  const hours = steps.map((s) => durationHours(s.duration)).filter((h): h is number => h !== null)
  if (hours.length === 0) return null
  return Math.max(1, Math.ceil(hours.reduce((sum, h) => sum + h, 0) / HOURS_PER_DAY - 1e-9))
}

/** All the projects that must be done before a project, near and far. */
export function projectsBefore(id: number, links: Pick<ScheduleInput, 'id' | 'dependsOn'>[]): Set<number> {
  const byId = new Map(links.map((p) => [p.id, p.dependsOn]))
  const seen = new Set<number>()
  const queue = [...(byId.get(id) ?? [])]
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (seen.has(next)) continue
    seen.add(next)
    queue.push(...(byId.get(next) ?? []))
  }
  return seen
}

/** The cost of a project. With no priced item, the budget stands in. */
export function projectCost(p: Pick<ScheduleInput, 'budget' | 'totals'>): Pick<ScheduledProject, 'cost' | 'costFrom' | 'spent' | 'left'> {
  const costFrom = p.totals.total > 0 ? 'items' : p.budget ? 'budget' : 'none'
  const cost = costFrom === 'items' ? p.totals.total : costFrom === 'budget' ? p.budget! : 0
  return { cost, costFrom, spent: p.totals.spent, left: cents(Math.max(0, cost - p.totals.spent)) }
}

/**
 * Put the open projects on a timeline. A project starts on the day after the
 * last project that it waits for, and not before today or its start date. A
 * project in progress keeps its start, and it does not end before today.
 * Finished and cancelled projects hold nothing up.
 */
export function buildSchedule(all: ScheduleInput[], today: string): Schedule {
  const open = new Map(all.filter((p) => isOpen(p.status)).map((p) => [p.id, p]))
  const placed = new Map<number, ScheduledProject>()
  const visiting = new Set<number>()

  const place = (p: ScheduleInput): ScheduledProject | null => {
    const known = placed.get(p.id)
    if (known) return known
    // The server refuses a loop. This stops one from old data.
    if (visiting.has(p.id)) return null
    visiting.add(p.id)
    const before = p.dependsOn.flatMap((id) => open.get(id) ?? []).flatMap((d) => place(d) ?? [])
    const days = Math.max(1, p.durationDays ?? p.estimatedDays ?? 1)
    const free = before.length ? plusDays(latest(...before.map((b) => b.end)), 1) : null
    const running = p.status === 'in_progress'
    const start = running ? (p.startDate ?? today) : latest(today, p.startDate, free)
    const planned = plusDays(start, days - 1)
    const end = running ? latest(planned, today) : planned
    const row: ScheduledProject = {
      id: p.id,
      title: p.title,
      status: p.status,
      start,
      end,
      days: between(start, end) + 1,
      durationFrom: p.durationDays !== null ? 'set' : p.estimatedDays !== null ? 'steps' : 'default',
      waitsFor: before.map((b) => b.id),
      critical: false,
      movedFrom: !running && p.startDate !== null && free !== null && free > p.startDate && start === free ? p.startDate : null,
      targetDate: p.targetDate,
      lateDays: p.targetDate !== null ? Math.max(0, between(p.targetDate, end)) : 0,
      ...projectCost(p),
      unpriced: p.totals.unpriced,
    }
    visiting.delete(p.id)
    placed.set(p.id, row)
    return row
  }
  for (const p of open.values()) place(p)

  // place() adds a project after the projects that it waits for, and the sort is stable.
  const projects = [...placed.values()].sort((a, b) => a.start.localeCompare(b.start))
  const sum = (field: 'cost' | 'spent' | 'left' | 'unpriced') => cents(projects.reduce((n, p) => n + p[field], 0))
  if (projects.length === 0) return { start: null, end: null, days: 0, projects, cost: 0, spent: 0, left: 0, unpriced: 0, months: [] }

  const end = latest(...projects.map((p) => p.end))
  const markCritical = (p: ScheduledProject) => {
    if (p.critical) return
    p.critical = true
    for (const id of p.waitsFor) {
      const b = placed.get(id)!
      if (plusDays(b.end, 1) === p.start) markCritical(b)
    }
  }
  projects.filter((p) => p.end === end).forEach(markCritical)

  const start = projects[0].start
  // Money still to spend cannot fall in a month that is over.
  const monthOf = (p: ScheduledProject) => latest(p.start, today).slice(0, 7)
  const costs = new Map<string, number>()
  for (const p of projects) if (p.left > 0) costs.set(monthOf(p), (costs.get(monthOf(p)) ?? 0) + p.left)
  const months: Schedule['months'] = []
  if (costs.size) {
    const keys = [...costs.keys()].sort()
    for (let m = keys[0]; m <= keys[keys.length - 1]; m = plusDays(`${m}-01`, 32).slice(0, 7)) months.push({ month: m, cost: cents(costs.get(m) ?? 0) })
  }
  return { start, end, days: between(start, end) + 1, projects, cost: sum('cost'), spent: sum('spent'), left: sum('left'), unpriced: sum('unpriced'), months }
}
