// The pure logic of Settings and the setup. No React Native here, so the unit tests can load it.
import { create } from 'qrcode'
import { ApiError } from '@/api/http'
import { todayIso } from '@/lib/dates'

/** The scope groups of src/lib/auth/scopes.ts on the server. */
export const SCOPE_GROUPS = [
  { key: 'tasks', label: 'Tasks', scopes: ['tasks:read', 'tasks:write'] },
  { key: 'shopping', label: 'Shopping', scopes: ['shopping:read', 'shopping:write'] },
  { key: 'meals', label: 'Meals', scopes: ['meals:read', 'meals:write'] },
  { key: 'recipes', label: 'Recipes', scopes: ['recipes:read', 'recipes:write'] },
  { key: 'vehicles', label: 'Vehicles', scopes: ['vehicles:read', 'vehicles:write'] },
  { key: 'vendors', label: 'Vendors', scopes: ['vendors:read', 'vendors:write'] },
  { key: 'quotes', label: 'Quotes', scopes: ['quotes:read', 'quotes:write'] },
  { key: 'appliances', label: 'Appliances', scopes: ['appliances:read', 'appliances:write'] },
  { key: 'activities', label: 'Activities', scopes: ['activities:read', 'activities:write'] },
  { key: 'finance', label: 'Finance', scopes: ['finance:read', 'finance:write'] },
  { key: 'projects', label: 'Projects', scopes: ['projects:read', 'projects:write'] },
  { key: 'sites', label: 'Site plan', scopes: ['sites:read', 'sites:write'] },
  { key: 'inventory', label: 'Inventory', scopes: ['inventory:read', 'inventory:write'] },
  { key: 'contacts', label: 'Contacts', scopes: ['contacts:read', 'contacts:write'] },
  { key: 'users', label: 'Users', scopes: ['users:read', 'users:write'] },
  { key: 'stats', label: 'Stats', scopes: ['stats:read'] },
] as const

export const ALL_SCOPES: string[] = SCOPE_GROUPS.flatMap((g) => [...g.scopes])

/** The 8 colours that a person can have. The server stores the hex value. */
export const PERSON_COLOURS = [
  { hex: '#3b82f6', label: 'Blue' },
  { hex: '#ef4444', label: 'Red' },
  { hex: '#22c55e', label: 'Green' },
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#8b5cf6', label: 'Violet' },
  { hex: '#ec4899', label: 'Pink' },
  { hex: '#06b6d4', label: 'Cyan' },
  { hex: '#f97316', label: 'Orange' },
] as const

/** What the Tuis app reads from the QR code. The same format as the old web Settings page. */
export function pairingUrl(server: string, code: string): string {
  return `tuis://pair?server=${encodeURIComponent(server)}&code=${code}`
}

/** "ABCD2345" as "ABCD-2345". */
export function formatPairingCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}

export function secondsLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.round((new Date(expiresAt).getTime() - now) / 1000))
}

export function parseScopes(scopes: string): string[] {
  try {
    const value: unknown = JSON.parse(scopes)
    return Array.isArray(value) ? value.filter((s): s is string => typeof s === 'string') : []
  } catch {
    return []
  }
}

/** Validate the expiry text. Empty means no expiry. Gives the ISO time at the end of that day, or an error. */
export function expiryFromText(text: string, today = todayIso()): { value: string | null } | { error: string } {
  const value = text.trim()
  if (!value) return { value: null }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(new Date(`${value}T23:59:59`).getTime())) return { error: 'Type the date as YYYY-MM-DD.' }
  if (value <= today) return { error: 'Choose a date after today.' }
  return { value: new Date(`${value}T23:59:59`).toISOString() }
}

/** A short text for the scopes of a token. */
export function scopeSummary(scopes: string[]): string {
  if (ALL_SCOPES.every((s) => scopes.includes(s))) return 'All areas, read and write'
  return SCOPE_GROUPS.filter((g) => g.scopes.some((s) => scopes.includes(s)))
    .map((g) => {
      const read = scopes.includes(g.scopes[0])
      const write = scopes.includes(`${g.scopes[0].split(':')[0]}:write`)
      return `${g.label} (${[read && 'read', write && 'write'].filter(Boolean).join(', ')})`
    })
    .join(' · ')
}

/** True when the time is before now. */
export function isPast(date: Date, now = new Date()): boolean {
  return date.getTime() < now.getTime()
}

/** Read a date from the server: "YYYY-MM-DD HH:MM:SS" (UTC) or ISO. */
export function parseServerDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const iso = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value) ? `${value.replace(' ', 'T')}Z` : value
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatServerDate(value: string | null | undefined): string | null {
  const date = parseServerDate(value)
  return date ? date.toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : null
}

const QUIET_ZONE = 4

/** One SVG path for the dark modules of a QR code: one rectangle for each run of dark modules in a row. */
export function qrPath(text: string): { size: number; path: string } {
  const { modules } = create(text, { errorCorrectionLevel: 'M' })
  const n = modules.size
  let path = ''
  for (let row = 0; row < n; row++) {
    let col = 0
    while (col < n) {
      if (!modules.data[row * n + col]) {
        col++
        continue
      }
      const start = col
      while (col < n && modules.data[row * n + col]) col++
      path += `M${start + QUIET_ZONE} ${row + QUIET_ZONE}h${col - start}v1h${start - col}z`
    }
  }
  return { size: n + QUIET_ZONE * 2, path }
}

export interface SetupInput {
  people: { name: string; color: string }[]
  household: string
  seedChores: boolean
  seedShopping: boolean
  seedRecipes: boolean
}

/** The checks of each step. Exported for the unit tests. */
export function setupError(step: number, input: SetupInput): string | null {
  if (step === 1 && !input.people[0]?.name.trim()) return 'Type your name.'
  if (step === 2 && !input.household.trim()) return 'Type a name for the household.'
  return null
}

/** The message for a failed sign-in. The server message shows as it is, for example the rate limit. */
export function signInError(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'The password is not correct.'
  if (error instanceof Error) return error.message
  return 'Tuis cannot sign you in. Try again.'
}

