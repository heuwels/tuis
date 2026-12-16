// The same rules as src/lib/tasks/next-due.ts on the server. The app uses
// them to show the new due date at once, before the server answers.
import { addDays, isoDate, parseIsoDate } from './dates'

const addMonths = (value: string, months: number) => {
  const d = parseIsoDate(value)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return isoDate(d)
}

const STEPS: Record<string, (from: string) => string> = {
  daily: (d) => addDays(d, 1),
  'twice-weekly': (d) => addDays(d, 3),
  weekly: (d) => addDays(d, 7),
  'weekly (ad-hoc)': (d) => addDays(d, 7),
  'bi-weekly': (d) => addDays(d, 14),
  fortnightly: (d) => addDays(d, 14),
  monthly: (d) => addMonths(d, 1),
  quarterly: (d) => addMonths(d, 3),
  'bi-annually': (d) => addMonths(d, 6),
  annual: (d) => addMonths(d, 12),
  annually: (d) => addMonths(d, 12),
}

export function calculateNextDue(frequency: string, from: string): string | null {
  const step = STEPS[frequency.trim().toLowerCase()]
  return step ? step(from) : null
}
