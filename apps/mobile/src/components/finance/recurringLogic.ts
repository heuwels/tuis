// Words and totals for the recurring costs. No React Native here, so the unit tests can use it.
import type { RecurringCost } from '@/api/recurring'
import { daysBetween } from '@/lib/dates'
import { COST_KINDS, periodsPerYear, type CostKind, type Outcome, type Period, type PeriodUnit } from '@/lib/recurring'
import { longDate, money } from './calc'

export const KIND_LABELS: Record<CostKind, string> = { insurance: 'Insurance', bill: 'Bills', subscription: 'Subscriptions', membership: 'Memberships' }
export const KIND_ICONS = { insurance: 'umbrella-outline', bill: 'document-text-outline', subscription: 'repeat-outline', membership: 'card-outline' } as const
export const KIND_HINTS: Record<CostKind, string> = {
  insurance: 'Home, car, health',
  bill: 'Rego, council rates, power, water',
  subscription: 'Internet, Spotify, software',
  membership: 'Driver licence, professional bodies, clubs',
}
export const OUTCOME_LABELS: Record<Outcome, string> = { stayed: 'Stayed', haggled: 'Haggled', switched: 'Switched' }

export const PERIODS: Period[] = (
  [
    [1, 'week'],
    [2, 'week'],
    [1, 'month'],
    [3, 'month'],
    [6, 'month'],
    [1, 'year'],
    [2, 'year'],
    [3, 'year'],
    [5, 'year'],
    [10, 'year'],
  ] as [number, PeriodUnit][]
).map(([everyCount, everyUnit]) => ({ everyCount, everyUnit }))

export const samePeriod = (a: Period, b: Period) => a.everyCount === b.everyCount && a.everyUnit === b.everyUnit

export function periodLabel(p: Period): string {
  if (p.everyCount === 1) return { week: 'Weekly', month: 'Monthly', year: 'Yearly' }[p.everyUnit]
  if (p.everyUnit === 'week' && p.everyCount === 2) return 'Fortnightly'
  if (p.everyUnit === 'month' && p.everyCount === 3) return 'Quarterly'
  return `Every ${p.everyCount} ${p.everyUnit}s`
}

/** A cost that charges the same price each time needs a record only when the price changes. */
export const chargesQuietly = (c: Period & { autoRenews: boolean; isEstimate: boolean }) => c.autoRenews && !c.isEstimate && periodsPerYear(c) > 1

/** The first choice of reminder: early for insurance, so there is time to get quotes. */
export function defaultRemindDays(kind: CostKind, c: Period & { autoRenews: boolean; isEstimate: boolean }): number | null {
  if (kind === 'insurance' && periodsPerYear(c) <= 1) return 30
  return chargesQuietly(c) ? null : 7
}

export const inUse = (costs: RecurringCost[]) => costs.filter((c) => !c.endedOn)

export function totalsByKind(costs: RecurringCost[]): { kind: CostKind; yearly: number; count: number }[] {
  return COST_KINDS.map((kind) => {
    const rows = inUse(costs).filter((c) => c.kind === kind)
    return { kind, yearly: rows.reduce((s, c) => s + c.yearly, 0), count: rows.length }
  })
}

export const yearlyTotal = (costs: RecurringCost[]) => inUse(costs).reduce((s, c) => s + c.yearly, 0)

/** The costs that need a person now: late, near the reminder day, or renewed with no new price. */
export function needAttention(costs: RecurringCost[], today: string): RecurringCost[] {
  return inUse(costs).filter((c) => c.needsPrice || c.dueOn < today || (c.remindDays !== null && daysBetween(today, c.dueOn) <= c.remindDays))
}

export function dueText(c: RecurringCost, today: string): string {
  if (c.endedOn) return `Stopped ${longDate(c.endedOn)}`
  if (c.needsPrice) return 'Renewed. Add the new price.'
  const days = daysBetween(today, c.dueOn)
  const verb = c.autoRenews && !c.isEstimate ? 'Renews' : 'Due'
  if (days < 0) return `Late since ${longDate(c.dueOn)}`
  if (days === 0) return `${verb} today`
  if (days === 1) return `${verb} tomorrow`
  return days <= 60 ? `${verb} in ${days} days` : `${verb} ${longDate(c.dueOn)}`
}

export function changeText(c: RecurringCost): string | null {
  if (!c.change || Math.abs(c.change.amount) < 0.005) return null
  const { amount, percent } = c.change
  const share = percent === null ? '' : ` (${Math.abs(Math.round(percent))}%)`
  return `${amount > 0 ? 'Up' : 'Down'} ${money(Math.abs(amount), !Number.isInteger(amount))}${share}`
}

/** Whole years with the provider, or null when it is less than one. */
export function yearsWithProvider(c: RecurringCost, today: string): number | null {
  if (!c.withProviderSince) return null
  const years = Math.floor(daysBetween(c.withProviderSince, today) / 365.25)
  return years >= 1 ? years : null
}

/** A loyalty tax sign: the price went up, and the household stayed with the same provider for a year or more. */
export function loyaltyTip(c: RecurringCost, today: string): string | null {
  if (c.endedOn || c.kind === 'membership' || c.kind === 'bill') return null
  const years = yearsWithProvider(c, today)
  if (!years || !c.change || c.change.amount <= 0 || (c.change.percent ?? 0) < 3) return null
  return `You've been with ${c.provider} for ${years} ${years === 1 ? 'year' : 'years'}, and the price went up ${Math.round(c.change.percent!)}% last time. It's worth getting other quotes.`
}
