// Sample data and routes for the contacts. See src/demo/areas.ts. The routes
// follow src/app/api/households/[householdId]/contacts of the Tuis server.
import type { Contact, ContactExport } from '@/api/contacts'
import { ApiError } from '@/api/http'
import { contactName, toVcards, validBirthday, type CardContact, type ContactEntry } from '@/lib/vcard'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'

interface ContactsState {
  contacts: Contact[]
}

const EMPTY: CardContact = { firstName: null, lastName: null, organisation: null, group: null, phones: [], emails: [], street: null, suburb: null, state: null, postcode: null, country: null, birthday: null, notes: null }
const mobile = (value: string): ContactEntry => ({ label: 'mobile', value })
const home = (value: string): ContactEntry => ({ label: 'home', value })
const work = (value: string): ContactEntry => ({ label: 'work', value })

function seed(): ContactsState {
  const stamp = '2026-11-02T09:00:00.000Z'
  const contact = (id: number, fields: Partial<CardContact>): Contact => ({ ...EMPTY, ...fields, id, householdId: 1, createdAt: stamp, updatedAt: stamp })
  return {
    contacts: [
      contact(951, { firstName: 'Nina', lastName: 'Patel', group: 'Neighbours', phones: [mobile('0491 570 156')], emails: [home('nina@example.com')], street: '14 Wattle Street', suburb: 'Thornbury', state: 'VIC', postcode: '3071', birthday: '--03-12', notes: 'Has our spare key. Waters the garden when we are away.' }),
      contact(952, { firstName: 'Margaret', lastName: 'Ellis', group: 'Family', phones: [home('(03) 5550 1234'), mobile('0491 570 157')], emails: [home('margaret@example.com')], street: '8 Lighthouse Road', suburb: 'Queenscliff', state: 'VIC', postcode: '3225', birthday: '1954-08-21' }),
      contact(953, { firstName: 'Tom', lastName: 'Ellis', group: 'Family', phones: [mobile('0491 570 158')], birthday: '1988-01-30' }),
      contact(954, { firstName: 'Priya', lastName: 'Raman', group: 'Friends', phones: [mobile('0491 570 159')], emails: [home('priya@example.com'), work('p.raman@example.org')] }),
      contact(955, { organisation: 'Northside Primary School', group: 'School', phones: [work('(03) 5550 4321')], emails: [work('office@example.edu')], notes: 'Report an absence before 9:00.' }),
      contact(956, { firstName: 'Dr Helen', lastName: 'Okafor', organisation: 'High Street Medical', group: 'Health', phones: [work('(03) 5550 8765')], street: '220 High Street', suburb: 'Northcote', state: 'VIC', postcode: '3070' }),
    ],
  }
}

function parse(body: any, current: CardContact): CardContact {
  const out = { ...current }
  for (const key of Object.keys(EMPTY) as (keyof CardContact)[]) {
    if (body?.[key] === undefined) continue
    if (key === 'phones' || key === 'emails') out[key] = (body[key] ?? []).filter((e: ContactEntry) => e.value.trim())
    else out[key] = body[key]?.trim() || null
  }
  if (out.birthday && !validBirthday(out.birthday)) throw new ApiError(400, 'birthday must be yyyy-MM-dd, or --MM-dd with no year')
  if (!contactName(out)) throw new ApiError(400, 'A contact needs a name or an organisation')
  return out
}

function handle(state: ContactsState, req: DemoRequest): unknown {
  const hid = Number(req.parts[1])
  const find = () => {
    const contact = state.contacts.find((c) => c.id === Number(req.parts[3]) && c.householdId === hid)
    if (!contact) throw new ApiError(404, 'Contact not found')
    return contact
  }
  const list = () => state.contacts.filter((c) => c.householdId === hid).sort((a, b) => contactName(a).localeCompare(contactName(b)))

  switch (req.route) {
    case 'GET households/:id/contacts':
      return list()
    case 'POST households/:id/contacts': {
      const contact: Contact = { ...parse(req.body, EMPTY), id: req.id(), householdId: hid, createdAt: req.now(), updatedAt: req.now() }
      state.contacts.push(contact)
      return contact
    }
    case 'GET households/:id/contacts/:id':
      return find()
    case 'PATCH households/:id/contacts/:id': {
      const contact = find()
      return Object.assign(contact, parse(req.body, contact), { updatedAt: req.now() })
    }
    case 'DELETE households/:id/contacts/:id': {
      const contact = find()
      state.contacts = state.contacts.filter((c) => c !== contact)
      return { success: true }
    }
    case 'GET households/:id/contacts/export': {
      const [id, group] = [req.params.get('id'), req.params.get('group')]
      const chosen = list().filter((c) => (!id || c.id === Number(id)) && (!group || c.group === group))
      if (chosen.length === 0) throw new ApiError(404, 'There are no contacts to export')
      const card = toVcards(chosen, req.params.get('for') === 'android' ? 'android' : 'ios')
      const name = `${(id ? contactName(chosen[0]) : (group ?? 'Tuis contacts')).replace(/[/\\]/g, ' ')}.vcf`
      return { url: `data:text/vcard;charset=utf-8,${encodeURIComponent(card)}`, name, count: chosen.length } satisfies ContactExport
    }
    default:
      return NO_ROUTE
  }
}

export const contacts = defineArea<ContactsState>({ key: 'contacts', seed, handle })
