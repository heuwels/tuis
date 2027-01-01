import { beforeEach, describe, expect, it } from 'vitest'
import type { Contact, ContactExport } from '@/api/contacts'
import { addressLines, birthdayParts, birthdayText, matchesContact, parseBirthday } from '@/components/contacts/logic'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const BASE = '/api/households/1/contacts'
const list = () => handle(db, 'GET', BASE, undefined) as Contact[]

describe('demo contacts', () => {
  it('adds, changes and deletes a contact', () => {
    const count = list().length
    const added = handle(db, 'POST', BASE, { firstName: ' Ada ', phones: [{ label: 'mobile', value: '1' }, { label: 'home', value: '' }] }) as Contact
    expect(added).toMatchObject({ firstName: 'Ada', phones: [{ label: 'mobile', value: '1' }], emails: [] })
    expect(handle(db, 'PATCH', `${BASE}/${added.id}`, { notes: 'x' })).toMatchObject({ firstName: 'Ada', notes: 'x' })
    expect(() => handle(db, 'PATCH', `${BASE}/${added.id}`, { firstName: null })).toThrow('needs a name')
    expect(list()).toHaveLength(count + 1)
    handle(db, 'DELETE', `${BASE}/${added.id}`, undefined)
    expect(list()).toHaveLength(count)
    expect(handle(db, 'GET', '/api/households/2/contacts', undefined)).toEqual([])
  })

  it('exports everyone, a group or one contact', () => {
    const run = (q: string) => handle(db, 'GET', `${BASE}/export?${q}`, undefined) as ContactExport
    expect(run('for=ios').count).toBe(list().length)
    expect(run('for=ios&group=Family')).toMatchObject({ count: 2, name: 'Family.vcf' })
    const nina = list().find((c) => c.firstName === 'Nina')!
    const text = (q: string) => decodeURIComponent(run(q).url.split(',').slice(1).join(','))
    expect(text(`for=android&id=${nina.id}`)).toContain('BDAY:--03-12')
    expect(text(`for=ios&id=${nina.id}`)).toContain('X-APPLE-OMIT-YEAR')
    expect(() => run('for=ios&group=Nobody')).toThrow('no contacts')
  })
})

describe('contact logic', () => {
  it('reads and writes a birthday, with and without the year', () => {
    expect(parseBirthday({ day: '12', month: '3', year: '' })).toBe('--03-12')
    expect(parseBirthday({ day: '1', month: '12', year: '1990' })).toBe('1990-12-01')
    expect(parseBirthday({ day: '', month: ' ', year: '' })).toBeNull()
    for (const bad of [{ day: '12', month: '', year: '' }, { day: '31', month: '2', year: '' }, { day: '1', month: '1', year: '90' }]) expect(parseBirthday(bad)).toBeUndefined()
    for (const value of ['--03-12', '1954-08-21']) expect(parseBirthday(birthdayParts(value))).toBe(value)
    expect([birthdayText('--03-12'), birthdayText('1954-08-21')]).toEqual(['12 March', '21 August 1954'])
  })

  it('searches the name, the address and the phone number', () => {
    const found = (text: string) => list().filter((c) => matchesContact(c, text)).map((c) => c.firstName ?? c.organisation)
    expect(found('patel nina')).toEqual(['Nina'])
    expect(found('queenscliff')).toEqual(['Margaret'])
    expect(found('0491570158')).toEqual(['Tom'])
    expect(found('nobody')).toEqual([])
  })

  it('writes the address as on an envelope', () => {
    expect(addressLines({ street: '1 High St', suburb: 'Kew', state: null, postcode: '3101', country: null })).toEqual(['1 High St', 'Kew 3101'])
  })
})
