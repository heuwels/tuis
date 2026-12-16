// Pure logic for the chore sheets. The unit tests load this file without React Native.

export interface Option {
  id: number
  label: string
  /** Extra text that the filter also finds, for example the location. */
  hint?: string | null
}

/** Show at most this many chips before the picker adds a filter field. */
export const FILTER_FROM = 8

/** The options that match a filter text. The selected option always stays. */
export function filterOptions(options: Option[], text: string, selected: number | null, limit = FILTER_FROM): { shown: Option[]; hidden: number } {
  const value = text.trim().toLowerCase()
  const matches = value ? options.filter((o) => o.label.toLowerCase().includes(value) || !!o.hint?.toLowerCase().includes(value)) : options
  const shown = matches.slice(0, limit)
  const chosen = options.find((o) => o.id === selected)
  if (chosen && !shown.includes(chosen)) shown.unshift(chosen)
  return { shown, hidden: Math.max(0, matches.length - limit) }
}

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime())

/** An error message for the date of a completion, or null. */
export function completionDateProblem(date: string, today: string): string | null {
  if (!isDate(date.trim())) return 'Type the date as yyyy-mm-dd.'
  if (date.trim() > today) return 'The date cannot be in the future.'
  return null
}
