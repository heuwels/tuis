import { beforeEach, describe, expect, it } from 'vitest'
import type { Appliance, Vendor } from '@/api/house'
import type { Task } from '@/api/types'
import { completionDateProblem, filterOptions, type Option } from '@/components/chores/options'
import { addDays, todayIso } from '@/lib/dates'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const get = <T>(url: string) => handle(db, 'GET', url, undefined) as T

describe('demo chores with an appliance', () => {
  it('stores the appliance of a new chore', () => {
    const appliance = get<Appliance[]>('/api/households/1/appliances')[0]
    const res = handle(db, 'POST', '/api/households/1/tasks', { name: 'Clean the filter', area: 'Kitchen', frequency: 'Monthly', applianceId: appliance.id }) as { id: number }
    expect(get<Task>(`/api/households/1/tasks/${res.id}`).applianceId).toBe(appliance.id)
  })

  it('stores no appliance when the request has none', () => {
    const res = handle(db, 'POST', '/api/households/1/tasks', { name: 'Dust', area: 'Lounge', frequency: 'Weekly' }) as { id: number }
    expect(get<Task>(`/api/households/1/tasks/${res.id}`).applianceId).toBeNull()
  })

  it('links and unlinks an appliance on update', () => {
    const task = get<Task[]>('/api/households/1/tasks')[0]
    const appliance = get<Appliance[]>('/api/households/1/appliances')[0]
    handle(db, 'PUT', `/api/households/1/tasks/${task.id}`, { applianceId: appliance.id })
    expect(get<Task>(`/api/households/1/tasks/${task.id}`).applianceId).toBe(appliance.id)
    handle(db, 'PUT', `/api/households/1/tasks/${task.id}`, { applianceId: null })
    expect(get<Task>(`/api/households/1/tasks/${task.id}`).applianceId).toBeNull()
  })
})

describe('demo completion with details', () => {
  it('stores the date, the person, the vendor and the cost', () => {
    const task = get<Task[]>('/api/households/1/tasks')[0]
    const vendor = get<Vendor[]>('/api/households/1/vendors')[0]
    const date = addDays(todayIso(), -2)
    const res = handle(db, 'POST', `/api/households/1/tasks/${task.id}/complete`, { completedDate: date, completedBy: 2, vendorId: vendor.id, cost: '150.00' }) as { lastCompleted: string }
    expect(res.lastCompleted).toBe(date)
    expect(db.completions.at(-1)).toMatchObject({ taskId: task.id, completedAt: date, completedBy: 2, vendorId: vendor.id, cost: '150.00' })
  })

  it('stores null for empty details, as the server does', () => {
    const task = get<Task[]>('/api/households/1/tasks')[0]
    handle(db, 'POST', `/api/households/1/tasks/${task.id}/complete`, { completedBy: null, vendorId: null, cost: '' })
    expect(db.completions.at(-1)).toMatchObject({ completedAt: todayIso(), completedBy: null, vendorId: null, cost: null })
  })
})

describe('filterOptions', () => {
  const options: Option[] = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, label: `Item ${i + 1}`, hint: i === 11 ? 'Garage' : null }))

  it('shows all options when no limit applies', () => {
    expect(filterOptions(options, '', null, 20).shown).toHaveLength(12)
  })

  it('limits the options and counts the rest', () => {
    const r = filterOptions(options, '', null, 8)
    expect(r.shown).toHaveLength(8)
    expect(r.hidden).toBe(4)
  })

  it('finds the label and the hint, without case', () => {
    expect(filterOptions(options, 'item 1', null).shown.map((o) => o.id)).toEqual([1, 10, 11, 12])
    expect(filterOptions(options, 'GARAGE', null).shown.map((o) => o.id)).toEqual([12])
  })

  it('keeps the selected option visible', () => {
    expect(filterOptions(options, 'garage', 3).shown.map((o) => o.id)).toEqual([3, 12])
  })
})

describe('completionDateProblem', () => {
  const today = '2026-12-17'
  it('accepts today and earlier days', () => {
    expect(completionDateProblem(today, today)).toBeNull()
    expect(completionDateProblem('2026-12-01', today)).toBeNull()
  })
  it('refuses a bad format and a future date', () => {
    expect(completionDateProblem('17/12/2026', today)).toMatch(/yyyy-mm-dd/)
    expect(completionDateProblem('2026-12-18', today)).toMatch(/future/)
  })
})
