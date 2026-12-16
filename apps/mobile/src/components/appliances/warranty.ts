// Pure helpers for appliances. They do not load React Native, so the unit tests can use them.
import { daysBetween, isoDate, parseIsoDate, todayIso } from '@/lib/dates'

export const APPLIANCE_LOCATIONS = ['Kitchen', 'Bathroom', 'Laundry', 'Garage', 'Bedroom', 'Living Room', 'Office', 'Basement', 'Outdoor', 'Other'] as const

export type WarrantyStatus = 'expired' | 'soon' | 'active'

/** The date that is a number of months after a date, as date-fns addMonths. */
export function addMonths(value: string, months: number): string {
  const d = parseIsoDate(value)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return isoDate(d)
}

/** The same rules as the web app: "soon" is three months or less before the expiry. */
export function warrantyStatus(expiry: string | null | undefined, today: string = todayIso()): WarrantyStatus | null {
  if (!expiry) return null
  const date = expiry.slice(0, 10)
  if (date < today) return 'expired'
  if (date <= addMonths(today, 3)) return 'soon'
  return 'active'
}

export const WARRANTY_LABELS: Record<WarrantyStatus, string> = {
  expired: 'Warranty expired',
  soon: 'Warranty ends soon',
  active: 'Under warranty',
}

/** A short text about the time to the expiry, for example "Ends in 12 days" or "Ended 3 months ago". */
export function warrantyDistance(expiry: string, today: string = todayIso()): string {
  const days = daysBetween(today, expiry.slice(0, 10))
  if (days === 0) return 'Ends today'
  const n = Math.abs(days)
  const amount = n < 45 ? `${n} ${n === 1 ? 'day' : 'days'}` : n < 545 ? `${Math.round(n / 30.44)} months` : `${Math.round(n / 365.25)} years`
  return days > 0 ? `Ends in ${amount}` : `Ended ${amount} ago`
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "4 March 2026". */
export function longDate(value: string): string {
  const d = parseIsoDate(value)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "4 Mar 2026". */
export function mediumDate(value: string): string {
  const d = parseIsoDate(value)
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`
}

/** True for an empty value or a real yyyy-MM-dd date. */
export function validDate(value: string): boolean {
  const v = value.trim()
  if (!v) return true
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false
  return isoDate(parseIsoDate(v)) === v
}

/** True for an empty value or a web address. */
export function validUrl(value: string): boolean {
  const v = value.trim()
  return !v || /^https?:\/\/[^\s]+\.[^\s]+/i.test(v)
}
