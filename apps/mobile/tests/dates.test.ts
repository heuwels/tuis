import { describe, expect, it } from 'vitest'
import type { Task } from '@/api/types'
import { addDays, choreBucket, groupChores, relativeDay, weekFrom } from '@/lib/dates'
import { calculateNextDue } from '@/lib/nextDue'

const today = '2026-03-10'
const task = (over: Partial<Task>): Task => ({
  id: 1,
  name: 'Chore',
  area: 'Kitchen',
  frequency: 'Weekly',
  assignedDay: null,
  season: null,
  notes: null,
  extendedNotes: null,
  assignedTo: null,
  applianceId: null,
  householdId: 1,
  lastCompleted: null,
  nextDue: today,
  createdAt: null,
  updatedAt: null,
  ...over,
})

describe('date helpers', () => {
  it('adds days across a month end', () => {
    expect(addDays('2026-01-30', 3)).toBe('2026-02-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('makes seven days for the meal week', () => {
    expect(weekFrom('2026-12-29')).toEqual(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04'])
  })

  it.each([
    ['2026-03-10', 'Today'],
    ['2026-03-11', 'Tomorrow'],
    ['2026-03-09', 'Yesterday'],
    ['2026-03-07', '3 days late'],
    ['2026-03-13', 'In 3 days'],
  ])('%s is %s', (date, label) => {
    expect(relativeDay(date, today)).toBe(label)
  })
})

describe('chore buckets', () => {
  it.each<[Partial<Task>, string]>([
    [{ frequency: 'Daily' }, 'daily'],
    [{ nextDue: null }, 'asNeeded'],
    [{ frequency: 'Weekly (Ad-hoc)' }, 'asNeeded'],
    [{ assignedDay: 'As needed' }, 'asNeeded'],
    [{ nextDue: '2026-03-09' }, 'overdue'],
    [{ nextDue: today }, 'today'],
    [{ nextDue: '2026-03-16' }, 'week'],
    [{ nextDue: '2026-03-17' }, 'later'],
    [{ nextDue: '' }, 'asNeeded'],
  ])('%o goes in %s', (over, bucket) => {
    expect(choreBucket(task(over), today)).toBe(bucket)
  })

  it('sorts each bucket by the due date', () => {
    const groups = groupChores([task({ id: 1, name: 'B', nextDue: '2026-03-05' }), task({ id: 2, name: 'A', nextDue: '2026-03-01' })], today)
    expect(groups.overdue.map((t) => t.id)).toEqual([2, 1])
  })
})

describe('calculateNextDue', () => {
  it.each([
    ['Daily', '2026-01-16'],
    ['Twice-Weekly', '2026-01-18'],
    ['Weekly', '2026-01-22'],
    ['Bi-Weekly', '2026-01-29'],
    ['fortnightly', '2026-01-29'],
    ['Monthly', '2026-02-15'],
    ['Quarterly', '2026-04-15'],
    ['Bi-Annually', '2026-07-15'],
    ['Annual', '2027-01-15'],
  ])('%s gives %s, as the server does', (frequency, expected) => {
    expect(calculateNextDue(frequency, '2026-01-15')).toBe(expected)
  })

  it('keeps the last day of a short month', () => {
    expect(calculateNextDue('Monthly', '2026-01-31')).toBe('2026-02-28')
  })

  it('gives no date for an ad-hoc chore', () => {
    expect(calculateNextDue('Ad-hoc', '2026-01-15')).toBeNull()
  })
})
