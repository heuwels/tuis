import { beforeEach, describe, expect, it } from 'vitest'
import type { ProjectDetail, ProjectSummary } from '@/api/projects'
import { seed } from '@/demo/seed'
import { handle, type DemoDb } from '@/demo/server'
import { addDays, todayIso } from '@/lib/dates'
import { ganttLayout } from '@/lib/gantt'
import { withPlace } from '@/lib/projects'
import { buildSchedule, type ScheduleInput } from '@/lib/schedule'

let db: DemoDb
beforeEach(() => {
  db = seed()
})
const list = () => handle(db, 'GET', '/api/households/1/projects', undefined) as ProjectSummary[]
const patch = (id: number, body: unknown) => handle(db, 'PATCH', `/api/households/1/projects/${id}`, body) as ProjectDetail

const project = (id: number, values: Partial<ScheduleInput> = {}): ScheduleInput => ({
  id,
  title: `Project ${id}`,
  status: 'planning',
  budget: null,
  targetDate: null,
  startDate: null,
  durationDays: null,
  estimatedDays: null,
  dependsOn: [],
  totals: { total: 0, spent: 0, unpriced: 0 },
  ...values,
})

describe('the timeline of the demo', () => {
  it('puts the boards after the shed, and the painting after the boards', () => {
    const today = todayIso()
    const s = buildSchedule(list(), today)
    const row = (id: number) => s.projects.find((p) => p.id === id)!
    expect(row(1)).toMatchObject({ start: addDays(today, 7), end: addDays(today, 21) })
    expect(row(2)).toMatchObject({ start: addDays(today, 22), days: 2, durationFrom: 'steps', lateDays: 2, cost: 250 })
    expect(row(3)).toMatchObject({ start: addDays(today, 24), costFrom: 'budget' })
    expect(s.projects.filter((p) => p.critical).map((p) => p.id)).toEqual([1, 2, 3])
    // A finished shed lets the boards start today.
    patch(1, { status: 'done' })
    expect(buildSchedule(list(), today).projects.find((p) => p.id === 2)!.start).toBe(today)
  })

  it('refuses a loop, and removes the links to a deleted project', () => {
    expect(() => patch(1, { dependsOn: [3] })).toThrow('already waits for')
    handle(db, 'DELETE', '/api/households/1/projects/1', undefined)
    expect(list().find((p) => p.id === 2)!.dependsOn).toEqual([])
  })
})

describe('an older server', () => {
  it('sends no timeline fields, so the app fills them in', () => {
    const { dependsOn: _d, startDate: _s, durationDays: _n, estimatedDays: _e, ...old } = list()[0]
    expect(withPlace(old as ProjectSummary)).toMatchObject({ dependsOn: [], startDate: null, durationDays: null, estimatedDays: null })
  })
})

describe('ganttLayout', () => {
  const today = '2027-01-01'
  it('places the bars, the arrows and the months', () => {
    const s = buildSchedule([project(1, { durationDays: 31 }), project(2, { dependsOn: [1], durationDays: 28 })], today)
    const g = ganttLayout(s, today, 590)
    expect(g.width).toBe(590)
    expect(g.bars).toEqual([
      { id: 1, x: 0, width: 309, target: null },
      { id: 2, x: 310, width: 279, target: null },
    ])
    expect(g.links).toEqual([{ from: 0, to: 1, x1: 309, x2: 318 }])
    expect(g.months).toEqual([
      { label: 'Jan', x: 0, showLabel: true },
      { label: 'Feb', x: 310, showLabel: true },
    ])
  })

  it('scrolls when the days do not fit, and leaves out a target far away', () => {
    const s = buildSchedule([project(1, { durationDays: 200, targetDate: '2032-01-01' })], today)
    const g = ganttLayout(s, today, 300)
    expect(g.width).toBe(600)
    expect(g.bars[0].target).toBeNull()
    expect(ganttLayout(buildSchedule([], today), today, 300).bars).toEqual([])
  })
})
