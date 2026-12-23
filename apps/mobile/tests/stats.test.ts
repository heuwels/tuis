import { describe, expect, it } from 'vitest'
import type { StatsResponse } from '@/api/types'
import { addDays, todayIso } from '@/lib/dates'
import { handle } from '@/demo/server'
import { seed } from '@/demo/seed'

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
