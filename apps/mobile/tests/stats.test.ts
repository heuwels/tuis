import { describe, expect, it } from 'vitest'
import type { RecentCompletion, StatsResponse } from '@/api/types'
import { bestDay, byPerson, dayLabel, fillDays, runningTotal, sortedAreas } from '@/components/stats/logic'
import { addDays, todayIso } from '@/lib/dates'
import { handle } from '@/demo/server'
import { seed } from '@/demo/seed'

describe('stats logic', () => {
  const today = '2026-12-17'

  it('fills the days with no completions and adds up repeated dates', () => {
    const days = fillDays(
      [
        { date: '2026-12-10', count: 2 },
        { date: '2026-12-10T08:00:00', count: 1 },
        { date: '2026-12-17', count: 1 },
      ],
      today,
    )
    expect(days).toHaveLength(31)
    expect(days[0]).toEqual({ date: '2026-11-17', count: 0 })
    expect(days.at(-1)).toEqual({ date: today, count: 1 })
    expect(days.find((d) => d.date === '2026-12-10')?.count).toBe(3)
    expect(runningTotal(days).at(-1)).toBe(4)
    expect(bestDay(days)).toEqual({ date: '2026-12-10', count: 3 })
    expect(bestDay(fillDays([], today))).toBeNull()
    expect(dayLabel('2026-12-05')).toBe('5')
  })

  it('sorts the areas, most first', () => {
    expect(sortedAreas([{ area: 'Kitchen', count: 1 }, { area: 'Garden', count: 3 }, { area: 'Bathroom', count: 1 }]).map((a) => a.area)).toEqual(['Garden', 'Bathroom', 'Kitchen'])
  })

  it('counts completions for each person', () => {
    const r = (completedBy: number | null, completedByName: string | null): RecentCompletion => ({ id: 1, taskId: 1, taskName: 'x', area: 'Kitchen', completedAt: today, completedBy, completedByName })
    expect(byPerson([r(1, 'Sam'), r(2, 'Alex'), r(2, 'Alex'), r(null, null)])).toEqual([
      { userId: 2, name: 'Alex', count: 2 },
      { userId: 1, name: 'Sam', count: 1 },
      { userId: null, name: 'Nobody', count: 1 },
    ])
  })
})

describe('stats demo route', () => {
  it('returns completions by day for the last 30 days, oldest first', () => {
    const db = seed()
    const today = todayIso()
    db.completions.push({ id: 900, taskId: 1, completedAt: addDays(today, -40), completedBy: 1 })
    const stats = handle(db, 'GET', '/api/households/1/stats', undefined) as StatsResponse
    expect(stats.completionsByDay.length).toBeGreaterThan(0)
    const dates = stats.completionsByDay.map((d) => d.date)
    expect([...dates].sort()).toEqual(dates)
    expect(dates.every((d) => d >= addDays(today, -30))).toBe(true)
    expect(stats.completionsByDay.find((d) => d.date === today)?.count).toBe(2)
  })
})
