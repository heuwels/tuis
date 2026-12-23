import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RecipeWithIngredients, Upcoming } from '@/api/types'
import { endpoints } from '@/api/endpoints'
import { ApiError } from '@/api/http'
import { handle, demoTransport, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'
import { addDays, todayIso } from '@/lib/dates'
import { normaliseTime, stepsToSend, describeStep } from '@/lib/prepSteps'
import { DEFAULT_PREFS, MAX_SCHEDULED, localTime, planNotifications, planSignature, type ReminderPrefs } from '@/lib/reminders/plan'

// The reminders: the plan that the device schedules, the prep steps of a
// recipe, the demo route, and the sync.

const on: ReminderPrefs = { ...DEFAULT_PREFS, enabled: true }

const data = (change: Partial<Upcoming> = {}): Upcoming => ({
  from: '2030-03-10',
  to: '2030-03-16',
  mealPrep: [],
  chores: [],
  houseDates: [],
  ...change,
})

// 06:00 on the first day, local time.
const morning = localTime('2030-03-10', '06:00')

describe('the plan', () => {
  it('makes nothing when reminders are off', () => {
    const d = data({ chores: [{ id: 1, name: 'Bins', area: 'Outside', nextDue: '2030-03-10', assignedTo: null }] })
    expect(planNotifications(d, DEFAULT_PREFS, 1, morning)).toEqual([])
  })

  it('reminds of each prep step at its local time', () => {
    const d = data({
      mealPrep: [
        { id: 'meal-1-step-1', mealDate: '2030-03-12', slot: 'main', recipeId: 7, recipeName: 'Beef stew', text: 'Take the beef out of the freezer', at: '2030-03-11T18:00' },
        { id: 'meal-1-step-2', mealDate: '2030-03-12', slot: 'main', recipeId: 7, recipeName: 'Beef stew', text: 'Start the slow cooker', at: '2030-03-12T08:00' },
        { id: 'meal-2-step-3', mealDate: '2030-03-15', slot: 'main', recipeId: 8, recipeName: 'Pie', text: 'Thaw the pastry', at: '2030-03-13T09:00' },
      ],
    })
    const plan = planNotifications(d, on, 1, morning)
    expect(plan.map((n) => [n.title, n.body, n.url])).toEqual([
      ['Take the beef out of the freezer', 'For Beef stew tomorrow.', '/recipes/7'],
      ['Start the slow cooker', 'For Beef stew today.', '/recipes/7'],
      ['Thaw the pastry', `For Pie on Friday.`, '/recipes/8'],
    ])
    expect(plan[0].at).toEqual(new Date(2030, 2, 11, 18, 0))
  })

  it('lists the chores of each day, with the late ones on the first day', () => {
    const d = data({
      chores: [
        { id: 1, name: 'Clean the shower', area: 'Bathroom', nextDue: '2030-03-08', assignedTo: 1 },
        { id: 2, name: 'Vacuum', area: 'Lounge', nextDue: '2030-03-10', assignedTo: null },
        { id: 3, name: 'Mow the lawn', area: 'Garden', nextDue: '2030-03-10', assignedTo: 2 },
        { id: 4, name: 'Bins', area: 'Outside', nextDue: '2030-03-12', assignedTo: 1 },
      ],
    })
    const plan = planNotifications(d, on, 1, morning)
    expect(plan.map((n) => [n.id, n.title, n.body])).toEqual([
      ['chores:2030-03-10', '2 chores for today', 'Late: Clean the shower. Today: Vacuum.'],
      ['chores:2030-03-12', '1 chore for today', 'Today: Bins.'],
    ])
    expect(plan[0].at).toEqual(new Date(2030, 2, 10, 7, 30))

    const everyone = planNotifications(d, { ...on, choresMineOnly: false }, 1, morning)
    expect(everyone[0].body).toBe('Late: Clean the shower. Today: Vacuum, Mow the lawn.')
  })

  it('reminds of house dates on each lead day in the window', () => {
    const d = data({ houseDates: [{ id: 'vehicle-1-rego', kind: 'rego', title: 'Rego for Corolla', date: '2030-03-20' }] })
    const plan = planNotifications(d, { ...on, houseLeadDays: [30, 7, 0] }, 1, morning)
    expect(plan.map((n) => [n.id, n.body, n.url])).toEqual([['house:vehicle-1-rego:7', 'Due in 7 days, on Wed 20 Mar.', '/vehicles']])
    expect(plan[0].at).toEqual(new Date(2030, 2, 13, 9, 0))
  })

  it('leaves out the times that are past, and the areas that are off', () => {
    const d = data({
      chores: [{ id: 1, name: 'Bins', area: 'Outside', nextDue: '2030-03-10', assignedTo: null }],
      mealPrep: [{ id: 'm', mealDate: '2030-03-11', slot: 'main', recipeId: 1, recipeName: 'Stew', text: 'Thaw', at: '2030-03-10T18:00' }],
    })
    expect(planNotifications(d, on, 1, localTime('2030-03-10', '08:00')).map((n) => n.id)).toEqual(['prep:m'])
    expect(planNotifications(d, { ...on, mealPrep: false, chores: false }, 1, morning)).toEqual([])
  })

  it('keeps at most 60 reminders, the soonest first', () => {
    const mealPrep = Array.from({ length: 80 }, (_, i) => ({ id: `m${i}`, mealDate: '2030-03-16', slot: 'main', recipeId: 1, recipeName: 'Stew', text: `Step ${i}`, at: `2030-03-1${1 + (i % 5)}T${String(8 + (i % 12)).padStart(2, '0')}:00` }))
    const plan = planNotifications(data({ mealPrep }), on, 1, morning)
    expect(plan).toHaveLength(MAX_SCHEDULED)
    expect(plan.every((n, i) => i === 0 || n.at >= plan[i - 1].at)).toBe(true)
  })

  it('gives the same signature for the same plan', () => {
    const d = data({ chores: [{ id: 1, name: 'Bins', area: 'Outside', nextDue: '2030-03-12', assignedTo: null }] })
    expect(planSignature(planNotifications(d, on, 1, morning))).toBe(planSignature(planNotifications(d, on, 1, morning)))
    expect(planSignature(planNotifications(d, on, 1, morning))).not.toBe(planSignature(planNotifications(d, { ...on, choreTime: '08:00' }, 1, morning)))
  })
})

describe('prep steps', () => {
  it('reads times in the usual forms', () => {
    expect(normaliseTime('18:00')).toBe('18:00')
    expect(normaliseTime('7:5')).toBe('07:05')
    expect(normaliseTime('0730')).toBe('07:30')
    expect(normaliseTime('7.30')).toBe('07:30')
    expect(normaliseTime('7')).toBe('07:00')
    expect(normaliseTime('24:00')).toBeNull()
    expect(normaliseTime('soon')).toBeNull()
  })

  it('sends the steps with text and refuses a bad time', () => {
    expect(stepsToSend([{ text: ' Thaw ', daysBefore: 1, time: '6pm' }])).toEqual({ error: 'Type the time of prep step 1 as HH:MM, for example 18:00.' })
    expect(stepsToSend([{ text: '', daysBefore: 1, time: 'x' }, { text: 'Thaw', daysBefore: 2, time: '9:00' }])).toEqual({ reminders: [{ text: 'Thaw', daysBefore: 2, time: '09:00' }] })
    expect(describeStep({ daysBefore: 1, time: '18:00' })).toBe('The day before at 18:00')
  })
})

describe('the demo server', () => {
  let db: DemoDb
  beforeEach(() => {
    db = seed()
  })

  it('keeps the prep steps of a recipe, and keeps them when a client sends none', () => {
    const { id } = handle(db, 'POST', '/api/recipes', { name: 'Roast', reminders: [{ text: 'Thaw the lamb', daysBefore: 1, time: '18:00' }] }) as { id: number }
    let r = handle(db, 'GET', `/api/recipes/${id}`, undefined) as RecipeWithIngredients
    expect(r.reminders).toMatchObject([{ text: 'Thaw the lamb', daysBefore: 1, time: '18:00' }])

    handle(db, 'PUT', `/api/recipes/${id}`, { name: 'Roast lamb' })
    r = handle(db, 'GET', `/api/recipes/${id}`, undefined) as RecipeWithIngredients
    expect(r.reminders).toHaveLength(1)

    handle(db, 'PUT', `/api/recipes/${id}`, { name: 'Roast lamb', reminders: [] })
    r = handle(db, 'GET', `/api/recipes/${id}`, undefined) as RecipeWithIngredients
    expect(r.reminders).toEqual([])

    expect(() => handle(db, 'PUT', `/api/recipes/${id}`, { name: 'x', reminders: [{ text: 'a', time: '25:00' }] })).toThrow(ApiError)
  })

  it('serves the reminders of the sample week', () => {
    const today = todayIso()
    const up = handle(db, 'GET', `/api/households/1/reminders?from=${today}&days=7`, undefined) as Upcoming
    expect(up.from).toBe(today)
    expect(up.to).toBe(addDays(today, 6))
    // The stir-fry is tomorrow: its step is today at 18:00.
    expect(up.mealPrep).toContainEqual(expect.objectContaining({ text: 'Take the chicken out of the freezer', at: `${today}T18:00`, mealDate: addDays(today, 1) }))
    expect(up.chores!.some((c) => c.nextDue < today)).toBe(true)
    // The rego of the family car is a recurring cost past the window. The home insurance is in it.
    expect(up.houseDates).toContainEqual(expect.objectContaining({ kind: 'recurring', title: 'Home insurance', leadDays: [30] }))
    expect(up.houseDates!.some((h) => h.kind === 'rego' && h.title.includes('Family car'))).toBe(false)
    expect(() => handle(db, 'GET', '/api/households/1/reminders?days=0', undefined)).toThrow(ApiError)
  })
})

describe('the sync', () => {
  const storage = new Map<string, string>()
  const applied: unknown[][] = []

  beforeEach(() => {
    storage.clear()
    applied.length = 0
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => void storage.set(k, v),
      removeItem: (k: string) => void storage.delete(k),
    })
    vi.resetModules()
    vi.doMock('@/lib/reminders/device', () => ({
      remindersSupported: true,
      applyPlan: async (plan: unknown[]) => void applied.push(plan),
      clearScheduled: async () => void applied.push([]),
    }))
  })

  it('schedules the plan once, and again only when it changes', async () => {
    const { syncReminders } = await import('@/lib/reminders/sync')
    const { readSyncState } = await import('@/lib/reminders/prefs')
    const api = endpoints(demoTransport(seed()))
    const noon = new Date()
    noon.setHours(12, 0, 0, 0)

    await syncReminders(api, { householdId: 1, userId: 1 }, on, noon)
    expect(applied).toHaveLength(1)
    expect((applied[0] as { title: string }[]).some((n) => n.title === 'Take the chicken out of the freezer')).toBe(true)
    expect(readSyncState().count).toBe(applied[0].length)

    await syncReminders(api, { householdId: 1, userId: 1 }, on, noon)
    expect(applied).toHaveLength(1)

    await syncReminders(api, { householdId: 1, userId: 1 }, { ...on, mealPrep: false }, noon)
    expect(applied).toHaveLength(2)

    // Off: the scheduled reminders go.
    await syncReminders(api, { householdId: 1, userId: 1 }, DEFAULT_PREFS, noon)
    expect(applied[2]).toEqual([])
  })

  it('marks an older server, and keeps the reminders when the server cannot answer', async () => {
    const { syncReminders } = await import('@/lib/reminders/sync')
    const { readSyncState } = await import('@/lib/reminders/prefs')
    const { ApiError: FreshApiError } = await import('@/api/http')
    const old = endpoints(async () => {
      throw new FreshApiError(404, 'Not found')
    })
    await syncReminders(old, { householdId: 1, userId: 1 }, on)
    expect(readSyncState().unsupported).toBe(true)
    expect(applied).toHaveLength(0)

    const offline = endpoints(async () => {
      throw new FreshApiError(0, 'Tuis cannot reach the server.')
    })
    await syncReminders(offline, { householdId: 1, userId: 1 }, on)
    expect(readSyncState().error).toBe('Tuis cannot reach the server.')
    expect(applied).toHaveLength(0)
  })
})
