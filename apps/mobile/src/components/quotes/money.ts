// Pure helpers for quotes. They do not load React Native, so the unit tests can use them.

export const QUOTE_STATUSES = ['pending', 'accepted', 'rejected', 'archived'] as const
export type QuoteStatusName = (typeof QUOTE_STATUSES)[number]

export const STATUS_LABELS: Record<QuoteStatusName, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  rejected: 'Rejected',
  archived: 'Archived',
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as QuoteStatusName] ?? status.charAt(0).toUpperCase() + status.slice(1)
}

const whole = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const exact = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 2 })

/** "$1,250" or, with cents, "$1,250.5". A negative amount gets a minus sign. */
export function money(amount: number, cents = false): string {
  return (cents ? exact : whole).format(amount)
}

/** A number from a form field, or null for an empty or bad value. */
export function parseAmount(value: string): number | null {
  const v = value.replace(/[$,\s]/g, '')
  if (!v) return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 ? n : null
}

/** The sum of the parts of a quote, or null when it has no parts. */
export function partsTotal(parts: (number | null | undefined)[]): number | null {
  const values = parts.filter((p): p is number => typeof p === 'number')
  return values.length ? Math.round(values.reduce((a, b) => a + b, 0) * 100) / 100 : null
}

export interface QuoteLike {
  status: string
  total: number
}

/** The count and the sum of the quotes of each status. */
export function statusTotals(quotes: QuoteLike[]): Record<QuoteStatusName, { count: number; total: number }> {
  const out = Object.fromEntries(QUOTE_STATUSES.map((s) => [s, { count: 0, total: 0 }])) as Record<QuoteStatusName, { count: number; total: number }>
  for (const q of quotes) {
    const entry = out[q.status as QuoteStatusName]
    if (!entry) continue
    entry.count += 1
    entry.total += q.total
  }
  return out
}

/** The budget after the pending quotes, as the web budget card shows it. */
export function budgetAfterPending(remaining: number, pendingTotal: number) {
  const after = remaining - pendingTotal
  return { after, overBudget: remaining < 0, pendingExceeds: pendingTotal > 0 && after < 0 }
}
