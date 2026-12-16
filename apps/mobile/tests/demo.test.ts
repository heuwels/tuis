import { beforeEach, describe, expect, it } from 'vitest'
import type { MealIngredientsResponse, ShoppingListWithItems, StatsResponse, Task } from '@/api/types'
import { todayIso } from '@/lib/dates'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

describe('demo server', () => {
  it('reports itself as a Tuis server', () => {
    expect(handle(db, 'GET', '/api/info', undefined)).toMatchObject({ name: 'Tuis', apiVersion: 1 })
  })

  it('lists the households of a person', () => {
    expect(handle(db, 'GET', '/api/households?userId=1', undefined)).toHaveLength(1)
    expect(handle(db, 'GET', '/api/households?userId=99', undefined)).toHaveLength(0)
  })

  it('completes a chore and moves the due date', () => {
    const late = (handle(db, 'GET', '/api/households/1/tasks', undefined) as Task[]).find((t) => t.name === 'Clean the shower')!
    const res = handle(db, 'POST', `/api/households/1/tasks/${late.id}/complete`, { completedBy: 1 }) as { nextDue: string }
    expect(res.nextDue > todayIso()).toBe(true)
    const stats = handle(db, 'GET', '/api/households/1/stats', undefined) as StatsResponse
    expect(stats.completionsThisWeek).toBeGreaterThan(0)
  })

  it('refuses a chore from a different household', () => {
    expect(() => handle(db, 'GET', '/api/households/2/tasks/3', undefined)).toThrow(/not found/)
  })

  it('adds, checks and clears shopping items', () => {
    handle(db, 'POST', '/api/shopping/items', { listId: 1, name: ' Butter ', quantity: null })
    const list = handle(db, 'GET', '/api/shopping/lists/1', undefined) as ShoppingListWithItems
    const butter = list.items.find((i) => i.name === 'Butter')!
    handle(db, 'PUT', `/api/shopping/items/${butter.id}`, { checked: true })
    const cleared = handle(db, 'POST', '/api/shopping/items/clear', { listId: 1 }) as { deleted: number }
    expect(cleared.deleted).toBe(3)
    expect(handle(db, 'GET', '/api/shopping/suggestions?q=but', undefined)).toContain('butter')
  })

  it('totals the ingredients of the planned meals', () => {
    const today = todayIso()
    const res = handle(db, 'GET', `/api/meals/ingredients?start=${today}&end=${today}`, undefined) as MealIngredientsResponse
    expect(res.ingredients.find((i) => i.name === 'Beef mince')?.displayQuantity).toBe('500g')
  })

  it('replaces a meal in the same slot', () => {
    const today = todayIso()
    handle(db, 'PUT', `/api/meals/${today}`, { slot: 'main', customMeal: 'Pizza' })
    const meals = handle(db, 'GET', `/api/meals?start=${today}&end=${today}`, undefined) as { slot: string; customMeal: string | null }[]
    expect(meals.filter((m) => m.slot === 'main')).toEqual([expect.objectContaining({ customMeal: 'Pizza' })])
  })

  it('says when it does not know a route', () => {
    expect(() => handle(db, 'GET', '/api/nothing-here', undefined)).toThrow(/does not support/)
  })
})
