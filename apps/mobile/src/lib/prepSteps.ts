// The prep steps of a recipe in the recipe form and the recipe view.
import type { RecipeReminder, RecipeReminderInput } from '@/api/types'

export const PREP_DAY_CHOICES = [0, 1, 2, 3] as const

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

/** "7:5", "0700" and "7.00" become "07:05", "07:00" and "07:00". Returns null for a time that is not valid. */
export function normaliseTime(value: string): string | null {
  const v = value.trim()
  let m = /^(\d{1,2})[:.](\d{1,2})$/.exec(v)
  if (!m) m = /^(\d{2})(\d{2})$/.exec(v)
  if (!m) m = /^(\d{1,2})()$/.exec(v)
  if (!m) return null
  const time = `${m[1].padStart(2, '0')}:${(m[2] || '0').padStart(2, '0')}`
  return TIME.test(time) ? time : null
}

export function dayLabel(daysBefore: number): string {
  if (daysBefore === 0) return 'On the day'
  if (daysBefore === 1) return 'The day before'
  return `${daysBefore} days before`
}

/** "The day before at 18:00". */
export function describeStep(step: Pick<RecipeReminder, 'daysBefore' | 'time'>): string {
  return `${dayLabel(step.daysBefore)} at ${step.time}`
}

export interface StepDraft {
  text: string
  daysBefore: number
  time: string
}

export const blankStep = (): StepDraft => ({ text: '', daysBefore: 1, time: '18:00' })

/** The steps to send, or an error for the first step with a bad time. Steps with no text are left out. */
export function stepsToSend(drafts: StepDraft[]): { reminders: RecipeReminderInput[] } | { error: string } {
  const reminders: RecipeReminderInput[] = []
  for (const [i, d] of drafts.entries()) {
    const text = d.text.trim()
    if (!text) continue
    const time = normaliseTime(d.time)
    if (!time) return { error: `Type the time of prep step ${i + 1} as HH:MM, for example 18:00.` }
    reminders.push({ text, daysBefore: d.daysBefore, time })
  }
  return { reminders }
}
