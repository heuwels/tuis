import { beforeEach, describe, expect, it } from 'vitest'
import { sizeText } from '@/components/files/logic'
import type { Appliance, ApplianceWithDetails, Quote, QuoteBudget, Vendor, VendorWithDetails } from '@/api/house'
import type { Task } from '@/api/types'
import { addMonths, validDate, validUrl, warrantyDistance, warrantyStatus } from '@/components/appliances/warranty'
import { budgetAfterPending, money, parseAmount, partsTotal, statusLabel, statusTotals } from '@/components/quotes/money'
import { mailUrl, parseCost, telUrl, totalCost, webHost, webUrl } from '@/components/vendors/contact'
import { addDays, todayIso } from '@/lib/dates'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const get = <T>(url: string) => handle(db, 'GET', url, undefined) as T

describe('demo appliances', () => {
  it('lists the appliances of the household, the latest change first', () => {
    const list = get<Appliance[]>('/api/households/1/appliances')
    expect(list.length).toBeGreaterThan(3)
    expect(list[0].name).toBe('Dishwasher')
    expect(get<Appliance[]>('/api/households/2/appliances')).toEqual([])
  })

  it('searches the name, brand and model, and filters by location', () => {
    expect(get<Appliance[]>('/api/households/1/appliances?search=bosch').map((a) => a.name)).toEqual(['Dishwasher'])
    expect(get<Appliance[]>('/api/households/1/appliances?search=WV9').map((a) => a.name)).toEqual(['Washing machine'])
    expect(get<Appliance[]>('/api/households/1/appliances?location=Kitchen').every((a) => a.location === 'Kitchen')).toBe(true)
  })

  it('needs a name', () => {
    expect(() => handle(db, 'POST', '/api/households/1/appliances', { name: '' })).toThrow('Name is required')
  })

  it('adds an appliance at the end of the list, as the server does', () => {
    const res = handle(db, 'POST', '/api/households/1/appliances', { name: 'Microwave', brand: 'Panasonic', location: '' }) as { success: boolean; id: number }
    expect(res.success).toBe(true)
    const list = get<Appliance[]>('/api/households/1/appliances')
    expect(list.at(-1)).toMatchObject({ id: res.id, name: 'Microwave', brand: 'Panasonic', location: null, updatedAt: null })
  })

  it('shows the linked chores and the service history', () => {
    const mower = get<Appliance[]>('/api/households/1/appliances?search=mower')[0]
    const detail = get<ApplianceWithDetails>(`/api/households/1/appliances/${mower.id}`)
    expect(detail.tasks.map((t) => t.name)).toEqual(['Mow the lawn'])
    expect(detail.serviceHistory.length).toBeGreaterThan(1)
    const dates = detail.serviceHistory.map((s) => s.completedAt)
    expect([...dates].sort().reverse()).toEqual(dates)
    expect(detail.serviceHistory.some((s) => s.cost === '$60' && s.vendorId)).toBe(true)
  })

  it('updates an appliance and clears empty fields', () => {
    const dishwasher = get<Appliance[]>('/api/households/1/appliances?search=dishwasher')[0]
    handle(db, 'PUT', `/api/households/1/appliances/${dishwasher.id}`, { name: '', brand: 'Miele', manualUrl: '' })
    const after = get<ApplianceWithDetails>(`/api/households/1/appliances/${dishwasher.id}`)
    expect(after).toMatchObject({ name: 'Dishwasher', brand: 'Miele', manualUrl: null, model: null })
  })

  it('unlinks the chores when it deletes an appliance', () => {
    const oven = get<Appliance[]>('/api/households/1/appliances?search=oven')[0]
    handle(db, 'DELETE', `/api/households/1/appliances/${oven.id}`, undefined)
    expect(() => get(`/api/households/1/appliances/${oven.id}`)).toThrow('Appliance not found')
    const tasks = get<Task[]>('/api/households/1/tasks')
    expect(tasks.find((t) => t.name === 'Clean the oven')?.applianceId).toBeNull()
  })

  it('refuses an appliance of another household', () => {
    const one = get<Appliance[]>('/api/households/1/appliances')[0]
    expect(() => handle(db, 'PUT', `/api/households/2/appliances/${one.id}`, { name: 'X' })).toThrow('Appliance not found')
    expect(() => handle(db, 'DELETE', `/api/households/2/appliances/${one.id}`, undefined)).toThrow('Appliance not found')
  })
})

describe('demo vendors', () => {
  it('searches the name and the notes, and filters by category', () => {
    expect(get<Vendor[]>('/api/households/1/vendors?search=harbour').map((v) => v.name)).toEqual(['Harbour Plumbing'])
    expect(get<Vendor[]>('/api/households/1/vendors?search=daikin').map((v) => v.name)).toEqual(['CoolBreeze Air'])
    expect(get<Vendor[]>('/api/households/1/vendors?category=Plumber')).toHaveLength(1)
  })

  it('shows the job history', () => {
    const garden = get<Vendor[]>('/api/households/1/vendors?category=Landscaping')[0]
    const detail = get<VendorWithDetails>(`/api/households/1/vendors/${garden.id}`)
    expect(detail.jobHistory.length).toBe(3)
    expect(totalCost(detail.jobHistory)).toBe(340)
  })

  it('adds, changes and deletes a vendor', () => {
    expect(() => handle(db, 'POST', '/api/households/1/vendors', {})).toThrow('Name is required')
    const { id } = handle(db, 'POST', '/api/households/1/vendors', { name: 'Roof Rescue', category: 'General', rating: 0 }) as { id: number }
    expect(get<VendorWithDetails>(`/api/households/1/vendors/${id}`)).toMatchObject({ name: 'Roof Rescue', rating: null, jobHistory: [] })
    handle(db, 'PUT', `/api/households/1/vendors/${id}`, { name: 'Roof Rescue', rating: 4, phone: '0400 000 000' })
    expect(get<Vendor>(`/api/households/1/vendors/${id}`)).toMatchObject({ rating: 4, phone: '0400 000 000', category: null })
    handle(db, 'DELETE', `/api/households/1/vendors/${id}`, undefined)
    expect(() => get(`/api/households/1/vendors/${id}`)).toThrow('Vendor not found')
  })

  it('keeps the quotes of a deleted vendor, with no vendor name', () => {
    const plumber = get<Vendor[]>('/api/households/1/vendors?category=Plumber')[0]
    handle(db, 'DELETE', `/api/households/1/vendors/${plumber.id}`, undefined)
    const quote = get<Quote[]>('/api/households/1/quotes').find((q) => q.vendorId === plumber.id)!
    expect(quote.vendorName).toBeNull()
  })
})

describe('demo quotes', () => {
  it('lists the quotes with the vendor name and category', () => {
    const list = get<Quote[]>('/api/households/1/quotes')
    expect(list.length).toBe(5)
    const hotWater = list.find((q) => q.description === 'Replace the hot water system')!
    expect(hotWater).toMatchObject({ vendorName: 'Harbour Plumbing', vendorCategory: 'Plumber', status: 'pending' })
    expect(list.find((q) => q.vendorId === null)).toMatchObject({ vendorName: null, vendorCategory: null })
    expect(list[0]).not.toHaveProperty('householdId')
  })

  it('filters by status', () => {
    const pending = get<Quote[]>('/api/households/1/quotes?status=pending')
    expect(pending.length).toBe(2)
    expect(pending.every((q) => q.status === 'pending')).toBe(true)
  })

  it('needs a description and a total', () => {
    expect(() => handle(db, 'POST', '/api/households/1/quotes', { total: 10 })).toThrow('Description and total are required')
    expect(() => handle(db, 'POST', '/api/households/1/quotes', { description: 'Paint' })).toThrow('Description and total are required')
  })

  it('adds a pending quote first in the list', () => {
    const { id } = handle(db, 'POST', '/api/households/1/quotes', { description: 'Paint the deck', total: 900, labour: 600 }) as { id: number }
    const list = get<Quote[]>('/api/households/1/quotes')
    expect(list[0]).toMatchObject({ id, status: 'pending', labour: 600, materials: null, vendorName: null })
  })

  it('changes only the fields that a PUT sends', () => {
    const quote = get<Quote[]>('/api/households/1/quotes?status=pending')[0]
    handle(db, 'PUT', `/api/households/1/quotes/${quote.id}`, { status: 'accepted' })
    const after = get<Quote>(`/api/households/1/quotes/${quote.id}`)
    expect(after).toMatchObject({ status: 'accepted', total: quote.total, description: quote.description, labour: quote.labour })
    handle(db, 'PUT', `/api/households/1/quotes/${quote.id}`, { labour: null })
    expect(get<Quote>(`/api/households/1/quotes/${quote.id}`).labour).toBeNull()
  })

  it('deletes a quote, and refuses one from another household', () => {
    const quote = get<Quote[]>('/api/households/1/quotes')[0]
    expect(() => handle(db, 'DELETE', `/api/households/2/quotes/${quote.id}`, undefined)).toThrow('Quote not found')
    handle(db, 'DELETE', `/api/households/1/quotes/${quote.id}`, undefined)
    expect(() => get(`/api/households/1/quotes/${quote.id}`)).toThrow('Quote not found')
  })

  it('has a Home Maintenance budget', () => {
    expect(get<QuoteBudget>('/api/quotes/budget')).toMatchObject({ found: true, categoryName: 'Home Maintenance' })
  })
})

describe('warranty logic', () => {
  const today = '2026-12-17'
  it('finds the status of a warranty', () => {
    expect(warrantyStatus(null, today)).toBeNull()
    expect(warrantyStatus('2026-12-16', today)).toBe('expired')
    expect(warrantyStatus('2026-12-17', today)).toBe('soon')
    expect(warrantyStatus('2027-03-17', today)).toBe('soon')
    expect(warrantyStatus('2027-03-18', today)).toBe('active')
  })

  it('adds months and keeps the end of a month', () => {
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28')
    expect(addMonths('2026-01-15', 12)).toBe('2027-01-15')
  })

  it('describes the time to the expiry', () => {
    expect(warrantyDistance('2026-12-17', today)).toBe('Ends today')
    expect(warrantyDistance('2026-12-18', today)).toBe('Ends in 1 day')
    expect(warrantyDistance('2026-11-17', today)).toBe('Ended 30 days ago')
    expect(warrantyDistance('2027-06-17', today)).toBe('Ends in 6 months')
    expect(warrantyDistance('2023-12-17', today)).toBe('Ended 3 years ago')
  })

  it('checks dates and links', () => {
    expect(validDate('')).toBe(true)
    expect(validDate('2026-02-28')).toBe(true)
    expect(validDate('2026-02-30')).toBe(false)
    expect(validDate('17/12/2026')).toBe(false)
    expect(validUrl('https://example.com/manual.pdf')).toBe(true)
    expect(validUrl('example')).toBe(false)
  })

  it('gives the demo a warranty that ends soon and one that has ended', () => {
    const list = get<Appliance[]>('/api/households/1/appliances')
    const statuses = list.map((a) => warrantyStatus(a.warrantyExpiry, todayIso()))
    expect(statuses).toContain('soon')
    expect(statuses).toContain('expired')
    expect(statuses).toContain('active')
    expect(addDays(todayIso(), 0)).toBe(todayIso())
  })
})

describe('vendor contact logic', () => {
  it('makes links', () => {
    expect(telUrl('(02) 9555 0142')).toBe('tel:0295550142')
    expect(telUrl('+61 412 345 678')).toBe('tel:+61412345678')
    expect(mailUrl(' a@b.com ')).toBe('mailto:a@b.com')
    expect(webUrl('example.com')).toBe('https://example.com')
    expect(webUrl('http://example.com')).toBe('http://example.com')
    expect(webHost('https://www.example.com.au/contact')).toBe('example.com.au')
  })

  it('reads free-text costs as the web app does', () => {
    expect(parseCost('$145.50')).toBe(145.5)
    expect(parseCost('about 60')).toBe(60)
    expect(parseCost('free')).toBe(0)
    expect(parseCost(null)).toBe(0)
  })
})

describe('quote money logic', () => {
  it('formats Australian dollars', () => {
    expect(money(3850)).toBe('$3,850')
    expect(money(145.5, true)).toBe('$145.5')
  })

  it('reads amounts and adds up the parts', () => {
    expect(parseAmount('$1,200.50')).toBe(1200.5)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(partsTotal([1200, null, 0.1, 0.2])).toBe(1200.3)
    expect(partsTotal([null, undefined])).toBeNull()
  })

  it('totals the quotes by status and compares the pending ones with the budget', () => {
    const totals = statusTotals([
      { status: 'pending', total: 100 },
      { status: 'pending', total: 50 },
      { status: 'accepted', total: 20 },
      { status: 'unknown', total: 5 },
    ])
    expect(totals.pending).toEqual({ count: 2, total: 150 })
    expect(totals.accepted).toEqual({ count: 1, total: 20 })
    expect(totals.archived.count).toBe(0)
    expect(budgetAfterPending(100, 150)).toEqual({ after: -50, overBudget: false, pendingExceeds: true })
    expect(budgetAfterPending(-10, 0)).toEqual({ after: -10, overBudget: true, pendingExceeds: false })
    expect(statusLabel('accepted')).toBe('Accepted')
    expect(statusLabel('odd')).toBe('Odd')
  })
})

describe('documents of an appliance', () => {
  const path = '/api/households/1/appliances/801'
  const files = (db: ReturnType<typeof seed>) => (handle(db, 'GET', path, undefined) as { files: { id: number; name: string }[] }).files

  it('adds, opens and deletes a document in the demo', () => {
    const db = seed()
    const before = files(db).length
    const added = handle(db, 'POST', `${path}/files`, { kind: 'warranty', name: 'a.pdf', contentType: 'application/pdf', size: 5, url: 'blob:x' }) as { id: number }
    expect(added).not.toHaveProperty('url')
    expect(files(db)).toHaveLength(before + 1)
    expect(handle(db, 'GET', `${path}/files/${added.id}/link`, undefined)).toEqual({ url: 'blob:x' })
    expect(() => handle(db, 'GET', `${path.replace('801', '802')}/files/${added.id}/link`, undefined)).toThrow('File not found')
    handle(db, 'DELETE', `${path}/files/${added.id}`, undefined)
    expect(files(db)).toHaveLength(before)
  })

  it('explains that a sample document has no file', () => {
    expect(() => handle(seed(), 'GET', `${path}/files/8101/link`, undefined)).toThrow(/sample documents/)
  })

  it('writes the size', () => {
    expect([sizeText(10), sizeText(184_000), sizeText(2_400_000), sizeText(30 * 1024 * 1024)]).toEqual(['1 KB', '180 KB', '2.3 MB', '30 MB'])
  })
})
