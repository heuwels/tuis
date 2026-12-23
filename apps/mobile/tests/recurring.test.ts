import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import type { RecurringCost } from '@/api/recurring'
import { changeText, defaultRemindDays, dueText, loyaltyTip, needAttention, periodLabel, totalsByKind, yearlyTotal } from '@/components/finance/recurringLogic'
import { seed } from '@/demo/seed'
import { handle } from '@/demo/server'
import { DEFAULT_PREFS, localTime, planNotifications } from '@/lib/reminders/plan'
import { addDays, todayIso } from '@/lib/dates'

const base = '/api/households/1/finance/recurring'
const today = todayIso()

it('uses the same rules as the server', () => {
  const read = (p: string) => fs.readFileSync(path.resolve(__dirname, p), 'utf8')
  expect(read('../src/lib/recurring.ts')).toBe(read('../../../src/lib/finance/recurring.ts'))
})

const cost = (c: Partial<RecurringCost>) =>
  ({ kind: 'insurance', provider: 'AAMI', everyCount: 1, everyUnit: 'year', autoRenews: true, isEstimate: false, remindDays: 30, endedOn: null, needsPrice: false, dueOn: '2026-07-01', yearly: 1200, amount: 1200, withProviderSince: '2022-07-01', change: { from: 1000, to: 1200, amount: 200, percent: 20 }, ...c }) as RecurringCost

describe('the words', () => {
  it('names the periods', () => {
    expect([1, 3, 6].map((everyCount) => periodLabel({ everyCount, everyUnit: 'month' }))).toEqual(['Monthly', 'Quarterly', 'Every 6 months'])
    expect(periodLabel({ everyCount: 2, everyUnit: 'week' })).toBe('Fortnightly')
    expect(periodLabel({ everyCount: 10, everyUnit: 'year' })).toBe('Every 10 years')
  })

  it('says when a cost is due', () => {
    expect(dueText(cost({}), '2026-06-30')).toBe('Renews tomorrow')
    expect(dueText(cost({ autoRenews: false }), '2026-06-01')).toBe('Due in 30 days')
    expect(dueText(cost({ autoRenews: false }), '2026-07-02')).toMatch(/^Late since/)
    expect(dueText(cost({ needsPrice: true }), '2026-07-02')).toBe('Renewed. Add the new price.')
  })

  it('shows the change and the loyalty tip only when they help', () => {
    expect(changeText(cost({}))).toBe('Up $200 (20%)')
    expect(changeText(cost({ change: { from: 1200, to: 1000, amount: -200, percent: -16.7 } }))).toBe('Down $200 (17%)')
    expect(loyaltyTip(cost({}), '2026-07-02')).toContain("You've been with AAMI for 4 years, and the price went up 20% last time.")
    expect(loyaltyTip(cost({ withProviderSince: '2026-01-01' }), '2026-07-02')).toBeNull()
    expect(loyaltyTip(cost({ kind: 'bill' }), '2026-07-02')).toBeNull()
  })

  it('finds the costs that need a person', () => {
    const soon = cost({ dueOn: '2026-07-01' })
    const later = cost({ dueOn: '2026-09-01' })
    const quiet = cost({ dueOn: '2026-07-01', remindDays: null })
    const stopped = cost({ dueOn: '2026-06-01', endedOn: '2026-05-01' })
    expect(needAttention([soon, later, quiet, stopped], '2026-06-10')).toEqual([soon])
  })

  it('reminds early for insurance, and never for a plain monthly plan', () => {
    const plan = { autoRenews: true, isEstimate: false }
    expect(defaultRemindDays('insurance', { ...plan, everyCount: 1, everyUnit: 'year' })).toBe(30)
    expect(defaultRemindDays('subscription', { ...plan, everyCount: 1, everyUnit: 'month' })).toBeNull()
    expect(defaultRemindDays('bill', { autoRenews: true, isEstimate: true, everyCount: 3, everyUnit: 'month' })).toBe(7)
  })
})

describe('the demo server', () => {
  it('adds a cost, records a renewal, stops it and deletes it', () => {
    const db = seed()
    const before = yearlyTotal(handle(db, 'GET', base, undefined) as RecurringCost[])
    const { id } = handle(db, 'POST', base, { name: 'Club', kind: 'membership', everyCount: 1, everyUnit: 'year', nextDue: addDays(today, 10), amount: 120 }) as { id: number }
    const list = handle(db, 'GET', base, undefined) as RecurringCost[]
    expect(yearlyTotal(list) - before).toBeCloseTo(120)
    expect(totalsByKind(list).reduce((s, k) => s + k.yearly, 0)).toBeCloseTo(yearlyTotal(list))
    handle(db, 'POST', `${base}/${id}/prices`, { date: today, amount: 150, renew: true })
    const renewed = handle(db, 'GET', `${base}/${id}`, undefined) as RecurringCost
    expect(renewed.yearly).toBe(150)
    expect(renewed.dueOn > addDays(today, 300)).toBe(true)
    handle(db, 'PUT', `${base}/${id}`, { endedOn: today })
    expect((handle(db, 'GET', `${base}/${id}`, undefined) as RecurringCost).yearly).toBe(0)
    handle(db, 'DELETE', `${base}/${id}`, undefined)
    expect(() => handle(db, 'GET', `${base}/${id}`, undefined)).toThrow(/not found/)
  })

  it('shows the dates of the costs on the vehicle', () => {
    const car = handle(seed(), 'GET', '/api/vehicles/1', undefined)
    expect(car).toMatchObject({ insuranceProvider: 'Banksia Cover', insuranceExpiry: addDays(today, 160), regoExpiry: addDays(today, 132) })
  })
})

it('reminds on the day that the cost asks for, and opens the cost', () => {
  const data = { from: '2030-03-10', to: '2030-03-16', mealPrep: [], chores: [], houseDates: [{ id: 'cost-4', kind: 'recurring' as const, title: 'Home insurance', date: '2030-04-11', leadDays: [30] }] }
  const plan = planNotifications(data, { ...DEFAULT_PREFS, enabled: true }, 1, localTime('2030-03-10', '06:00'))
  expect(plan.map((n) => [n.at.getDate(), n.url])).toEqual([[12, '/finance/recurring/4']])
})
