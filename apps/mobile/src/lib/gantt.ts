// The positions of the bars, the arrows and the months of the project
// timeline. It does not load React Native, so the unit tests can use it.
import { addDays, daysBetween, parseIsoDate } from './dates'
import type { Schedule } from './schedule'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** The least room for a day. A long timeline scrolls sideways. */
const MIN_DAY = 3
const MIN_LABEL = 34

export function ganttLayout(schedule: Schedule, today: string, viewWidth: number) {
  if (!schedule.start || !schedule.end || viewWidth <= 0) return { width: 0, today: 0, months: [], bars: [], links: [] }
  const targets = schedule.projects.flatMap((p) => p.targetDate ?? [])
  const first = [schedule.start, today].sort()[0]
  // A target far in the future must not squash the bars. Leave it out when it does not fit.
  const span = daysBetween(first, schedule.end) + 1
  const last = [schedule.end, today, ...targets.filter((t) => daysBetween(first, t) < span * 1.5)].sort().pop()!
  const days = daysBetween(first, last) + 1
  const perDay = Math.max(MIN_DAY, viewWidth / days)
  const width = Math.max(viewWidth, Math.ceil(days * perDay))
  const x = (date: string) => daysBetween(first, date) * perDay

  const bars = schedule.projects.map((p) => {
    const target = p.targetDate !== null && p.targetDate >= first && p.targetDate <= last ? x(p.targetDate) + perDay - 1 : null
    return { id: p.id, x: x(p.start), width: Math.max(4, p.days * perDay - 1), target }
  })
  const index = new Map(schedule.projects.map((p, i) => [p.id, i]))
  const links = schedule.projects.flatMap((p, to) =>
    p.waitsFor.map((id) => {
      const from = index.get(id)!
      return { from, to, x1: bars[from].x + bars[from].width, x2: bars[to].x + Math.min(8, bars[to].width / 2) }
    }),
  )

  const months: { label: string; x: number; showLabel: boolean }[] = []
  let labelEnd = -Infinity
  for (let date = first; date <= last; ) {
    const d = parseIsoDate(date)
    const next = addDays(`${date.slice(0, 7)}-01`, 32).slice(0, 7) + '-01'
    const left = x(date)
    const room = Math.min(width, x(next)) - left
    const showLabel = left >= labelEnd && room >= MIN_LABEL
    if (showLabel) labelEnd = left + MIN_LABEL
    months.push({ label: d.getMonth() === 0 && months.length ? `Jan ${d.getFullYear()}` : MONTHS[d.getMonth()], x: left, showLabel })
    date = next
  }
  return { width, today: x(today), months, bars, links }
}
