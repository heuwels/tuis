// The rules of GET /api/households/:id/reminders, for the demo server. This
// is a copy of src/lib/reminders.ts on the server. If you change one, change
// both.
import type { ChoreDue, HouseDate, HouseDateKind, MealPrepReminder, RecipeReminder, Upcoming } from '@/api/types'
import { addDays } from './dates'
import { dueOn, type CostRules } from './recurring'

export const HOUSE_DATE_LEAD_DAYS = 90
export const MAX_DAYS_BEFORE = 14

export interface UpcomingSource {
  meals: { id: number; date: string; slot: string; recipeId: number | null }[]
  recipes: { id: number; name: string }[]
  reminders: (RecipeReminder & { recipeId: number })[]
  tasks: { id: number; name: string; area: string; nextDue: string | null; assignedTo: number | null; householdId: number | null }[]
  vehicles: { id: number; name: string; regoCostId?: number | null; insuranceCostId?: number | null; regoExpiry: string | null; insuranceExpiry: string | null; warrantyExpiryDate: string | null }[]
  costs?: (CostRules & { id: number; name: string; householdId: number; remindDays: number | null })[]
  appliances: { id: number; name: string; warrantyExpiry: string | null; householdId: number | null }[]
}

export function upcomingFrom(source: UpcomingSource, householdId: number, from: string, days: number): Upcoming {
  const to = addDays(from, days - 1)

  const mealPrep: MealPrepReminder[] = []
  for (const meal of source.meals) {
    const recipe = source.recipes.find((r) => r.id === meal.recipeId)
    if (!recipe || meal.date < from || meal.date > addDays(to, MAX_DAYS_BEFORE)) continue
    for (const step of source.reminders.filter((r) => r.recipeId === recipe.id)) {
      const day = addDays(meal.date, -step.daysBefore)
      if (day < from || day > to) continue
      mealPrep.push({ id: `meal-${meal.id}-step-${step.id}`, mealDate: meal.date, slot: meal.slot, recipeId: recipe.id, recipeName: recipe.name, text: step.text, at: `${day}T${step.time}` })
    }
  }
  mealPrep.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))

  const chores: ChoreDue[] = source.tasks
    .filter((t) => t.householdId === householdId && t.nextDue && t.nextDue.slice(0, 10) <= to)
    .map((t) => ({ id: t.id, name: t.name, area: t.area, nextDue: t.nextDue!.slice(0, 10), assignedTo: t.assignedTo }))
    .sort((a, b) => a.nextDue.localeCompare(b.nextDue) || a.id - b.id)

  const until = addDays(to, HOUSE_DATE_LEAD_DAYS)
  const houseDates: HouseDate[] = []
  const add = (id: string, kind: HouseDateKind, title: string, value: string | null, leadDays?: number[]) => {
    const date = value?.slice(0, 10)
    if (date && date >= from && date <= until) houseDates.push({ id, kind, title, date, ...(leadDays && { leadDays }) })
  }
  const costs = (source.costs ?? []).filter((c) => c.householdId === householdId && !c.endedOn)
  for (const c of costs) if (c.remindDays !== null) add(`cost-${c.id}`, 'recurring', c.name, dueOn(c, from), [c.remindDays])
  // A recurring cost of this household gives its own reminder.
  const own = (id: number | null | undefined) => costs.some((c) => c.id === id)
  for (const v of source.vehicles) {
    if (!own(v.regoCostId)) add(`vehicle-${v.id}-rego`, 'rego', `Rego for ${v.name}`, v.regoExpiry)
    if (!own(v.insuranceCostId)) add(`vehicle-${v.id}-insurance`, 'insurance', `Insurance for ${v.name}`, v.insuranceExpiry)
    add(`vehicle-${v.id}-warranty`, 'vehicle-warranty', `Warranty for ${v.name}`, v.warrantyExpiryDate)
  }
  for (const a of source.appliances.filter((x) => x.householdId === householdId)) {
    add(`appliance-${a.id}-warranty`, 'appliance-warranty', `Warranty for ${a.name}`, a.warrantyExpiry)
  }
  houseDates.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))

  return { from, to, mealPrep, chores, houseDates }
}
