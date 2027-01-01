// Pure helpers for the contacts. They do not load React Native, so the unit tests can use them.
import type { Contact } from '@/api/contacts'
import { contactName, validBirthday, type ContactLabel } from '@/lib/vcard'

export const CONTACT_GROUPS = ['Family', 'Friends', 'Neighbours', 'School', 'Health', 'Work', 'Other'] as const

export const LABEL_NAMES: Record<ContactLabel, string> = { mobile: 'Mobile', home: 'Home', work: 'Work', other: 'Other' }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "12 March" or "21 August 1954". */
export function birthdayText(birthday: string): string {
  const [year, month, day] = birthday.startsWith('--') ? [null, ...birthday.slice(2).split('-')] : birthday.split('-')
  return [Number(day), MONTHS[Number(month) - 1], year].filter(Boolean).join(' ')
}

export interface BirthdayParts {
  day: string
  month: string
  year: string
}

export function birthdayParts(birthday: string | null): BirthdayParts {
  if (!birthday) return { day: '', month: '', year: '' }
  const [year, month, day] = birthday.startsWith('--') ? ['', ...birthday.slice(2).split('-')] : birthday.split('-')
  return { day: String(Number(day)), month: String(Number(month)), year }
}

/** The birthday as the server keeps it, null when it is empty, or undefined when it is not a date. */
export function parseBirthday({ day, month, year }: BirthdayParts): string | null | undefined {
  const [d, m, y] = [day.trim(), month.trim(), year.trim()]
  if (!d && !m && !y) return null
  const value = `${y || '-'}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  return validBirthday(value) ? value : undefined
}

/** The address as the lines of an envelope. */
export function addressLines(c: Pick<Contact, 'street' | 'suburb' | 'state' | 'postcode' | 'country'>): string[] {
  return [c.street, [c.suburb, c.state, c.postcode].filter(Boolean).join(' '), c.country].filter((x): x is string => !!x)
}

/** Each word of the search must be in the contact. A phone number matches with and without spaces. */
export function matchesContact(c: Contact, search: string): boolean {
  const text = search.trim().toLowerCase()
  if (!text) return true
  const digits = text.replace(/[\s()+-]/g, '')
  if (/^\d{3,}$/.test(digits) && c.phones.some((p) => p.value.replace(/\D/g, '').includes(digits))) return true
  const all = [contactName(c), c.organisation, c.group, c.notes, ...addressLines(c), ...c.phones.map((p) => p.value), ...c.emails.map((e) => e.value)].join(' ').toLowerCase()
  return text.split(/\s+/).every((word) => all.includes(word))
}

export const countText = (n: number) => (n === 1 ? '1 contact' : `${n} contacts`)
