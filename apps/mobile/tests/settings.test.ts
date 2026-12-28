import { beforeEach, describe, expect, it } from 'vitest'
import { ApiError, parsePairingLink } from '@/api/http'
import type { Household, HouseholdMember, User } from '@/api/types'
import {
  ALL_SCOPES,
  expiryFromText,
  formatPairingCode,
  formatServerDate,
  isPast,
  pairingUrl,
  parseScopes,
  parseServerDate,
  PERSON_COLOURS,
  qrPath,
  scopeSummary,
  secondsLeft,
  setupError,
  signInError,
} from '@/components/settings/logic'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const call = <T>(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown) => handle(db, method, url, body) as T
const status = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return e instanceof ApiError ? e.status : -1
  }
  return 200
}

describe('demo people', () => {
  it('adds, edits and reads a person', () => {
    const { id } = call<{ id: number }>('POST', '/api/users', { name: 'Jordan', color: '#22c55e' })
    expect(call<User[]>('GET', '/api/users').map((u) => u.name)).toContain('Jordan')
    call('PUT', `/api/users/${id}`, { name: 'Jordie', color: '#f97316' })
    expect(call<User>('GET', `/api/users/${id}`)).toMatchObject({ name: 'Jordie', color: '#f97316' })
  })

  it('needs a name and gives a default colour', () => {
    expect(status(() => call('POST', '/api/users', {}))).toBe(400)
    const { id } = call<{ id: number }>('POST', '/api/users', { name: 'Kim' })
    expect(call<User>('GET', `/api/users/${id}`).color).toBe('#3b82f6')
  })

  it('deletes a person only when nothing refers to the person, like the server with foreign keys', () => {
    expect(status(() => call('DELETE', '/api/users/2'))).toBe(500)
    const { id } = call<{ id: number }>('POST', '/api/users', { name: 'Temp' })
    call('DELETE', `/api/users/${id}`)
    expect(status(() => call('GET', `/api/users/${id}`))).toBe(404)
    expect(status(() => call('DELETE', '/api/users/999'))).toBe(404)
  })
})

describe('demo households', () => {
  it('creates a household with its owner, renames it and deletes it with its chores', () => {
    const { id } = call<{ id: number }>('POST', '/api/households', { name: 'Beach house', userId: 2 })
    expect(call<Household[]>('GET', '/api/households?userId=2').map((h) => h.name)).toContain('Beach house')
    expect(call<HouseholdMember[]>('GET', `/api/households/${id}/members`)).toEqual([expect.objectContaining({ id: 2, role: 'owner' })])
    call('PUT', `/api/households/${id}`, { name: 'Shack' })
    expect(call<Household>('GET', `/api/households/${id}`).name).toBe('Shack')
    expect(status(() => call('PUT', `/api/households/${id}`, { name: '' }))).toBe(400)

    expect(db.tasks.some((t) => t.householdId === 1)).toBe(true)
    call('DELETE', '/api/households/1')
    expect(db.tasks.some((t) => t.householdId === 1)).toBe(false)
    expect(db.members.some((m) => m.householdId === 1)).toBe(false)
    expect(status(() => call('GET', '/api/households/1'))).toBe(404)
  })

  it('adds and removes members with the server rules', () => {
    const { id: kim } = call<{ id: number }>('POST', '/api/users', { name: 'Kim' })
    call('POST', '/api/households/1/members', { userId: kim, role: 'member' })
    expect(status(() => call('POST', '/api/households/1/members', { userId: kim }))).toBe(409)
    expect(status(() => call('POST', '/api/households/1/members', {}))).toBe(400)
    expect(call<HouseholdMember[]>('GET', '/api/households/1/members').map((m) => m.name)).toContain('Kim')

    // Sam is the only owner.
    expect(() => call('DELETE', '/api/households/1/members?userId=1')).toThrow(/last owner/)
    call('DELETE', `/api/households/1/members?userId=${kim}`)
    call('DELETE', '/api/households/1/members?userId=2')
    expect(() => call('DELETE', '/api/households/1/members?userId=1')).toThrow(/last member/)
    expect(status(() => call('DELETE', '/api/households/1/members'))).toBe(400)
  })
})

describe('demo browser-only routes', () => {
  it('answers as a server without tokens, pairing or calendar', () => {
    expect(call('GET', '/api/tokens')).toEqual([])
    expect(status(() => call('POST', '/api/tokens', { name: 'x', scopes: ['tasks:read'] }))).toBe(403)
    expect(status(() => call('POST', '/api/pair/start', {}))).toBe(403)
    expect(call('GET', '/api/calendar/settings')).toEqual({ connected: false })
    expect(call('GET', '/api/session')).toEqual({ passwordRequired: false, signedIn: true })
    expect(status(() => call('POST', '/api/session', { password: 'x' }))).toBe(400)
  })

  it('refuses the setup when the server has more than one person', () => {
    expect(call('GET', '/api/setup')).toEqual({ needsSetup: false })
    expect(status(() => call('POST', '/api/setup', { seedChores: true, householdId: 1 }))).toBe(409)
  })
})

describe('pairing', () => {
  it('makes a link that the app scanner reads', () => {
    const link = pairingUrl('https://tuis.example.com:8443', 'ABCD2345')
    expect(link).toBe('tuis://pair?server=https%3A%2F%2Ftuis.example.com%3A8443&code=ABCD2345')
    expect(parsePairingLink(link)).toEqual({ server: 'https://tuis.example.com:8443', code: 'ABCD2345' })
  })

  it('formats the code and counts down', () => {
    expect(formatPairingCode('ABCD2345')).toBe('ABCD-2345')
    const now = Date.parse('2026-01-01T00:00:00Z')
    expect(secondsLeft('2026-01-01T00:10:00Z', now)).toBe(600)
    expect(secondsLeft('2025-12-31T23:59:00Z', now)).toBe(0)
  })

  it('draws a QR code as one path inside a quiet zone', () => {
    const qr = qrPath(pairingUrl('http://192.168.1.20:3000', 'ABCD2345'))
    expect(qr.size).toBeGreaterThanOrEqual(21 + 8)
    expect(qr.path.startsWith('M4 4h7')).toBe(true) // The top-left finder pattern is 7 modules wide.
  })
})

describe('tokens', () => {
  it('reads the scopes text', () => {
    expect(parseScopes('["tasks:read","tasks:write"]')).toEqual(['tasks:read', 'tasks:write'])
    expect(parseScopes('nonsense')).toEqual([])
  })

  it('summarises the scopes', () => {
    expect(scopeSummary(ALL_SCOPES)).toBe('All areas, read and write')
    expect(scopeSummary(['tasks:read', 'tasks:write', 'stats:read'])).toBe('Tasks (read, write) · Stats (read)')
    expect(scopeSummary(['activities:write'])).toBe('Activities (write)')
  })

  it('checks the expiry date', () => {
    expect(expiryFromText('', '2026-05-01')).toEqual({ value: null })
    expect(expiryFromText('next week', '2026-05-01')).toHaveProperty('error')
    expect(expiryFromText('2026-05-01', '2026-05-01')).toHaveProperty('error')
    const result = expiryFromText('2026-06-01', '2026-05-01')
    expect('value' in result && result.value?.startsWith('2026-06')).toBe(true)
  })

  it('reads the dates of the server', () => {
    expect(parseServerDate('2026-03-04 05:06:07')?.toISOString()).toBe('2026-03-04T05:06:07.000Z')
    expect(parseServerDate('2026-03-04T05:06:07.000Z')?.getTime()).toBe(Date.parse('2026-03-04T05:06:07Z'))
    expect(parseServerDate('soon')).toBeNull()
    expect(formatServerDate(null)).toBeNull()
    // Servers before the fix sent this text in place of a time.
    expect(formatServerDate('CURRENT_TIMESTAMP')).toBeNull()
    expect(isPast(new Date('2020-01-01'))).toBe(true)
  })
})

describe('setup and sign-in', () => {
  const input = { people: [{ name: '', color: PERSON_COLOURS[0].hex }], household: 'Home', seedChores: true, seedShopping: true, seedRecipes: true }

  it('needs a name and a household name', () => {
    expect(setupError(1, input)).toBe('Type your name.')
    expect(setupError(1, { ...input, people: [{ name: 'Sam', color: '#3b82f6' }] })).toBeNull()
    expect(setupError(2, { ...input, household: ' ' })).toBe('Type a name for the household.')
  })

  it('shows the message of the server, also for the rate limit', () => {
    expect(signInError(new ApiError(401, 'Incorrect password'))).toBe('The password is not correct.')
    expect(signInError(new ApiError(429, 'Too many attempts. Try again later.'))).toBe('Too many attempts. Try again later.')
  })

  it('offers the 8 colours of the old web app', () => {
    expect(PERSON_COLOURS.map((c) => c.hex)).toEqual(['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'])
  })
})
