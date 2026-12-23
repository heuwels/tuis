// The demo server: an in-memory copy of the Tuis API with sample data. App
// Review uses it, and a new person can try the app before they set up a
// server. It follows the contracts in src/api/types.ts. Changes last until the
// app closes.
import { ApiError, type Method, type Transport } from '@/api/http'
import type {
  Household,
  HouseholdMember,
  MealPlanEntry,
  MealPlanRow,
  Recipe,
  RecipeIngredient,
  RecipeReminder,
  RecipeWriteRequest,
  RecentCompletion,
  ShoppingItem,
  ShoppingList,
  StatsResponse,
  Task,
  User,
} from '@/api/types'
import { addDays, todayIso } from '@/lib/dates'
import { calculateNextDue } from '@/lib/nextDue'
import { demoCosts, withCostDates } from './recurring'
import { upcomingFrom, type UpcomingSource } from '@/lib/upcoming'
import { AREA_MODULES, NO_ROUTE } from './areas'
import { seed } from './seed'

export interface DemoDb {
  users: User[]
  households: Household[]
  members: { householdId: number; userId: number; role: string }[]
  tasks: Task[]
  completions: { id: number; taskId: number; completedAt: string; completedBy: number | null; vendorId?: number | null; cost?: string | null; previous?: { lastCompleted: string | null; nextDue: string | null } }[]
  lists: ShoppingList[]
  items: ShoppingItem[]
  history: Map<string, number>
  meals: MealPlanRow[]
  recipes: Recipe[]
  ingredients: RecipeIngredient[]
  reminders: (RecipeReminder & { recipeId: number })[]
  /** The data of each area module in src/demo/areas.ts, by key. */
  areas: Record<string, unknown>
}

let nextId = 1000
const id = () => ++nextId
const now = () => new Date().toISOString()
const ok = { success: true as const }
const created = (newId: number) => ({ success: true as const, id: newId })

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

function stats(db: DemoDb, hid: number, today: string): StatsResponse {
  const tasks = db.tasks.filter((t) => t.householdId === hid)
  const taskIds = new Set(tasks.map((t) => t.id))
  const completions = db.completions.filter((c) => taskIds.has(c.taskId))
  const weekday = (new Date().getDay() + 6) % 7
  const weekStart = addDays(today, -weekday)
  const monthStart = `${today.slice(0, 8)}01`
  const notDaily = tasks.filter((t) => t.frequency !== 'Daily' && t.nextDue)
  const byArea = new Map<string, number>()
  const byTask = new Map<number, number>()
  const byDay = (list: typeof completions) => {
    const days = new Map<string, number>()
    for (const c of list) days.set(c.completedAt, (days.get(c.completedAt) ?? 0) + 1)
    return days
  }
  for (const c of completions.filter((c) => c.completedAt >= monthStart)) {
    const task = tasks.find((t) => t.id === c.taskId)!
    byArea.set(task.area, (byArea.get(task.area) ?? 0) + 1)
    byTask.set(task.id, (byTask.get(task.id) ?? 0) + 1)
  }
  return {
    totalTasks: tasks.length,
    overdueTasks: notDaily.filter((t) => t.nextDue! < today).length,
    tasksDueSoon: notDaily.filter((t) => t.nextDue! >= today && t.nextDue! <= addDays(today, 7)).length,
    completionsThisWeek: completions.filter((c) => c.completedAt >= weekStart).length,
    completionsThisMonth: completions.filter((c) => c.completedAt >= monthStart).length,
    // Like the server: the last 30 days, grouped by the completedAt text, oldest first.
    completionsByDay: [...byDay(completions.filter((c) => c.completedAt >= addDays(today, -30)))]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, count]) => ({ date, count })),
    completionsByArea: [...byArea].map(([area, count]) => ({ area, count })),
    mostCompletedTasks: [...byTask]
      .map(([taskId, count]) => {
        const t = tasks.find((x) => x.id === taskId)!
        return { taskId, taskName: t.name, area: t.area, count }
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  }
}

function recent(db: DemoDb, hid: number, today: string): RecentCompletion[] {
  const weekStart = addDays(today, -((new Date().getDay() + 6) % 7))
  return db.completions
    .filter((c) => c.completedAt >= weekStart)
    .map((c) => ({ c, task: db.tasks.find((t) => t.id === c.taskId) }))
    .filter(({ task }) => task?.householdId === hid)
    .sort((a, b) => b.c.completedAt.localeCompare(a.c.completedAt) || b.c.id - a.c.id)
    .slice(0, 30)
    .map(({ c, task }) => ({
      id: c.id,
      taskId: c.taskId,
      taskName: task!.name,
      area: task!.area,
      completedAt: c.completedAt,
      completedBy: c.completedBy,
      completedByName: db.users.find((u) => u.id === c.completedBy)?.name ?? null,
    }))
}

/** The same checks as parseReminders() on the server. Throws 400 for a bad step. */
function checkReminders(input: unknown): RecipeWriteRequest['reminders'] {
  if (input === undefined) return undefined
  if (!Array.isArray(input)) throw new ApiError(400, 'reminders must be a list')
  const out = input
    .filter((r) => typeof r?.text === 'string' && r.text.trim())
    .map((r) => ({ text: String(r.text).trim(), daysBefore: r.daysBefore ?? 1, time: r.time ?? '18:00' }))
  for (const r of out) {
    if (r.text.length > 200) throw new ApiError(400, 'A reminder can have 200 characters at most')
    if (!Number.isInteger(r.daysBefore) || r.daysBefore < 0 || r.daysBefore > 14) throw new ApiError(400, 'daysBefore must be a whole number from 0 to 14')
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time)) throw new ApiError(400, 'time must be HH:MM (24-hour)')
  }
  if (out.length > 10) throw new ApiError(400, 'A recipe can have 10 reminders at most')
  return out
}

function writeReminders(db: DemoDb, recipeId: number, reminders: RecipeWriteRequest['reminders']) {
  if (!reminders) return
  db.reminders = db.reminders.filter((r) => r.recipeId !== recipeId)
  for (const r of reminders) db.reminders.push({ id: id(), recipeId, ...r })
}

function writeRecipe(db: DemoDb, recipeId: number, body: RecipeWriteRequest) {
  if (!body.ingredients) return
  db.ingredients = db.ingredients.filter((i) => i.recipeId !== recipeId)
  body.ingredients.forEach((ing, index) => {
    if (!ing.name?.trim()) return
    const amount = ing.amount === null || ing.amount === undefined || ing.amount === '' ? null : Number(ing.amount)
    const unit = ing.unit || null
    db.ingredients.push({
      id: id(),
      recipeId,
      name: ing.name.trim(),
      amount: Number.isFinite(amount) ? amount : null,
      unit,
      quantity: amount && unit ? `${amount}${unit === 'whole' ? '' : ` ${unit}`}`.trim() : ing.quantity || null,
      section: ing.section || null,
      sortOrder: index,
    })
  })
}

function ingredientsFor(db: DemoDb, start: string, end: string) {
  const totals = new Map<string, { name: string; amount: number | null; unit: string | null; parts: string[] }>()
  for (const meal of db.meals.filter((m) => m.date >= start && m.date <= end && m.recipeId)) {
    for (const ing of db.ingredients.filter((i) => i.recipeId === meal.recipeId)) {
      const key = `${ing.name.toLowerCase()}|${ing.unit ?? ''}`
      const entry = totals.get(key) ?? { name: ing.name, amount: ing.amount === null ? null : 0, unit: ing.unit, parts: [] }
      if (ing.amount !== null && entry.amount !== null) entry.amount += ing.amount * (meal.servingsMultiplier ?? 1)
      else if (ing.quantity) entry.parts.push(ing.quantity)
      totals.set(key, entry)
    }
  }
  const onList = new Set(db.items.filter((i) => !i.checked).map((i) => i.name.toLowerCase()))
  return {
    ingredients: [...totals.values()].map((e) => {
      const amount = e.amount === null ? null : Math.round(e.amount * 100) / 100
      const displayQuantity = amount !== null && e.unit ? (e.unit === 'whole' ? String(amount) : `${amount}${['g', 'kg', 'mL', 'L'].includes(e.unit) ? '' : ' '}${e.unit}`) : e.parts.join(' + ')
      return { name: e.name, amount, unit: e.unit as never, displayQuantity }
    }),
    onList: [...onList],
  }
}

/** Route one request. Exported for the unit tests. */
export function handle(db: DemoDb, method: Method, url: string, body: any): unknown {
  const [path, query = ''] = url.split('?')
  const params = new URLSearchParams(query)
  const parts = path.replace(/^\/api\//, '').split('/')
  const today = todayIso()
  const route = `${method} ${parts.map((p) => (/^\d+$/.test(p) ? ':id' : /^\d{4}-\d{2}-\d{2}$/.test(p) ? ':date' : p)).join('/')}`
  const n = (i: number) => Number(parts[i])

  switch (route) {
    case 'GET info':
      return { name: 'Tuis', apiVersion: 1, needsSetup: false, passwordRequired: false }
    case 'GET users':
      return [...db.users].sort((a, b) => a.name.localeCompare(b.name))
    case 'GET households': {
      const userId = Number(params.get('userId'))
      if (!userId) return db.households
      return db.households.filter((h) => db.members.some((m) => m.householdId === h.id && m.userId === userId))
    }
    case 'GET households/:id/members':
      return db.members
        .filter((m) => m.householdId === n(1))
        .map((m): HouseholdMember => {
          const u = db.users.find((x) => x.id === m.userId)!
          return { id: u.id, name: u.name, color: u.color, role: m.role }
        })

    // Chores
    case 'GET households/:id/tasks':
      return db.tasks.filter((t) => t.householdId === n(1))
    case 'POST households/:id/tasks': {
      if (!body?.name || !body.area || !body.frequency) throw new ApiError(400, 'Name, area, and frequency are required')
      const task: Task = {
        id: id(),
        name: body.name,
        area: body.area,
        frequency: body.frequency,
        assignedDay: body.assignedDay || null,
        season: body.season || null,
        notes: body.notes || null,
        extendedNotes: body.extendedNotes || null,
        assignedTo: body.assignedTo || null,
        applianceId: body.applianceId || null,
        householdId: n(1),
        lastCompleted: null,
        nextDue: body.nextDue || null,
        createdAt: now(),
        updatedAt: now(),
      }
      db.tasks.push(task)
      return created(task.id)
    }
    case 'GET households/:id/tasks/:id':
    case 'PUT households/:id/tasks/:id':
    case 'DELETE households/:id/tasks/:id':
    case 'POST households/:id/tasks/:id/complete':
    case 'DELETE households/:id/tasks/:id/complete':
    case 'POST households/:id/tasks/:id/snooze': {
      const task = db.tasks.find((t) => t.id === n(3) && t.householdId === n(1)) ?? notFound('Task')
      if (method === 'GET') return task
      if (method === 'PUT') {
        for (const [k, v] of Object.entries(body ?? {})) if (v !== undefined) (task as any)[k] = v
        task.updatedAt = now()
        return ok
      }
      if (method === 'DELETE' && parts[4] === 'complete') {
        const newest = db.completions.filter((c) => c.taskId === task.id).sort((a, b) => b.id - a.id)[0]
        if (!newest) throw new ApiError(409, 'This chore is not done yet')
        db.completions = db.completions.filter((c) => c !== newest)
        Object.assign(task, newest.previous ?? { lastCompleted: null, nextDue: today })
        return { success: true, lastCompleted: task.lastCompleted, nextDue: task.nextDue, undone: 1 }
      }
      if (method === 'DELETE') {
        db.tasks = db.tasks.filter((t) => t !== task)
        db.completions = db.completions.filter((c) => c.taskId !== task.id)
        return ok
      }
      if (parts[4] === 'complete') {
        const completedAt = body?.completedDate || today
        db.completions.push({ id: id(), taskId: task.id, completedAt, completedBy: body?.completedBy || null, vendorId: body?.vendorId || null, cost: body?.cost || null, previous: { lastCompleted: task.lastCompleted, nextDue: task.nextDue } })
        task.lastCompleted = completedAt
        task.nextDue = calculateNextDue(task.frequency, today)
        return { success: true, lastCompleted: completedAt, nextDue: task.nextDue }
      }
      const days = ({ '1day': 1, '3days': 3, '1week': 7, '2weeks': 14 } as Record<string, number>)[body?.duration] ?? 1
      task.nextDue = addDays(today, days)
      return { success: true, nextDue: task.nextDue }
    }
    case 'GET households/:id/reminders': {
      const from = params.get('from') ?? today
      const days = Number(params.get('days') ?? 14)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) throw new ApiError(400, 'from must be a date (YYYY-MM-DD)')
      if (!Number.isInteger(days) || days < 1 || days > 60) throw new ApiError(400, 'days must be from 1 to 60')
      const vehicles = (db.areas.vehicles as { vehicles: UpcomingSource['vehicles'] } | undefined)?.vehicles ?? []
      const appliances = (db.areas.house as { appliances: UpcomingSource['appliances'] } | undefined)?.appliances ?? []
      return upcomingFrom({ meals: db.meals, recipes: db.recipes, reminders: db.reminders, tasks: db.tasks, vehicles: withCostDates(vehicles, db, from), appliances, costs: demoCosts(db) }, n(1), from, days)
    }
    case 'GET households/:id/stats':
      return stats(db, n(1), today)
    case 'GET households/:id/stats/recent-completions':
      return recent(db, n(1), today)

    // Shopping
    case 'GET shopping/lists':
      return db.lists.map((l) => {
        const items = db.items.filter((i) => i.listId === l.id)
        return { ...l, itemCount: items.length, checkedCount: items.filter((i) => i.checked).length }
      })
    case 'POST shopping/lists': {
      if (!body?.name) throw new ApiError(400, 'Name is required')
      const list: ShoppingList = { id: id(), name: body.name, color: body.color ?? '#3b82f6', sortOrder: 0, createdAt: now(), updatedAt: now() }
      db.lists.push(list)
      return created(list.id)
    }
    case 'GET shopping/lists/:id': {
      const list = db.lists.find((l) => l.id === n(2)) ?? notFound('List')
      return { ...list, items: db.items.filter((i) => i.listId === list.id) }
    }
    case 'PUT shopping/lists/:id': {
      const list = db.lists.find((l) => l.id === n(2)) ?? notFound('List')
      Object.assign(list, { name: body?.name ?? list.name, color: body?.color ?? list.color, updatedAt: now() })
      return ok
    }
    case 'DELETE shopping/lists/:id':
      db.lists = db.lists.filter((l) => l.id !== n(2))
      db.items = db.items.filter((i) => i.listId !== n(2))
      return ok
    case 'POST shopping/items': {
      if (!body?.listId || !body.name) throw new ApiError(400, 'listId and name are required')
      const name = String(body.name).trim()
      const item: ShoppingItem = { id: id(), listId: body.listId, name, quantity: body.quantity || null, checked: false, sortOrder: 0, addedBy: body.addedBy ?? null, createdAt: now() }
      db.items.push(item)
      db.history.set(name.toLowerCase(), (db.history.get(name.toLowerCase()) ?? 0) + 1)
      return created(item.id)
    }
    case 'PUT shopping/items/:id': {
      const item = db.items.find((i) => i.id === n(2)) ?? notFound('Item')
      Object.assign(item, body)
      return ok
    }
    case 'DELETE shopping/items/:id':
      if (!db.items.some((i) => i.id === n(2))) notFound('Item')
      db.items = db.items.filter((i) => i.id !== n(2))
      return ok
    case 'POST shopping/items/clear': {
      const before = db.items.length
      db.items = db.items.filter((i) => !(i.listId === body?.listId && i.checked))
      return { success: true, deleted: before - db.items.length }
    }
    case 'GET shopping/suggestions': {
      const text = (params.get('q') ?? '').toLowerCase()
      if (!text) return []
      return [...db.history]
        .filter(([name]) => name.includes(text))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([name]) => name)
    }

    // Meals
    case 'GET meals': {
      const start = params.get('start')
      const end = params.get('end')
      if (!start || !end) throw new ApiError(400, 'start and end dates are required')
      return db.meals
        .filter((m) => m.date >= start && m.date <= end)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((m): MealPlanEntry => {
          const r = db.recipes.find((x) => x.id === m.recipeId)
          return { ...m, recipeName: r?.name ?? null, recipePrepTime: r?.prepTime ?? null, recipeCookTime: r?.cookTime ?? null, recipeImageUrl: r?.imageUrl ?? null }
        })
    }
    case 'PUT meals/:date': {
      const slot = body?.slot ?? 'main'
      const values = { recipeId: body?.recipeId ?? null, servingsMultiplier: body?.servingsMultiplier ?? 1, customMeal: body?.customMeal ?? null, notes: body?.notes ?? null }
      const existing = db.meals.find((m) => m.date === parts[1] && m.slot === slot)
      if (existing) Object.assign(existing, values)
      else db.meals.push({ id: id(), date: parts[1], slot, createdAt: now(), ...values })
      return ok
    }
    case 'DELETE meals/:date': {
      const slot = params.get('slot')
      db.meals = db.meals.filter((m) => !(m.date === parts[1] && (!slot || m.slot === slot)))
      return ok
    }
    case 'GET meals/ingredients': {
      const start = params.get('start')
      const end = params.get('end')
      if (!start || !end) throw new ApiError(400, 'start and end dates are required')
      return ingredientsFor(db, start, end)
    }

    // Recipes
    case 'GET recipes': {
      const text = (params.get('q') ?? '').toLowerCase()
      return db.recipes.filter((r) => r.name.toLowerCase().includes(text)).sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
    }
    case 'POST recipes': {
      if (!body?.name) throw new ApiError(400, 'Name is required')
      const reminders = checkReminders(body.reminders)
      const recipe: Recipe = {
        id: id(),
        name: body.name,
        description: body.description || null,
        instructions: body.instructions || null,
        prepTime: body.prepTime || null,
        cookTime: body.cookTime || null,
        servings: body.servings || null,
        category: body.category || 'main',
        imageUrl: body.imageUrl || null,
        createdAt: now(),
        updatedAt: now(),
      }
      db.recipes.push(recipe)
      writeRecipe(db, recipe.id, body)
      writeReminders(db, recipe.id, reminders)
      return created(recipe.id)
    }
    case 'GET recipes/:id': {
      const recipe = db.recipes.find((r) => r.id === n(1)) ?? notFound('Recipe')
      return {
        ...recipe,
        ingredients: db.ingredients.filter((i) => i.recipeId === recipe.id).sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        reminders: db.reminders.filter((r) => r.recipeId === recipe.id).map(({ id: rid, text, daysBefore, time }) => ({ id: rid, text, daysBefore, time })),
      }
    }
    case 'PUT recipes/:id': {
      const recipe = db.recipes.find((r) => r.id === n(1)) ?? notFound('Recipe')
      const reminders = checkReminders(body?.reminders)
      Object.assign(recipe, {
        name: body?.name ?? recipe.name,
        description: body?.description || null,
        instructions: body?.instructions || null,
        prepTime: body?.prepTime || null,
        cookTime: body?.cookTime || null,
        servings: body?.servings || null,
        category: body?.category || 'main',
        imageUrl: body?.imageUrl || null,
        updatedAt: now(),
      })
      writeRecipe(db, recipe.id, body ?? {})
      writeReminders(db, recipe.id, reminders)
      return ok
    }
    case 'DELETE recipes/:id':
      if (!db.recipes.some((r) => r.id === n(1))) notFound('Recipe')
      db.recipes = db.recipes.filter((r) => r.id !== n(1))
      db.ingredients = db.ingredients.filter((i) => i.recipeId !== n(1))
      db.reminders = db.reminders.filter((r) => r.recipeId !== n(1))
      for (const m of db.meals) if (m.recipeId === n(1)) m.recipeId = null
      return ok
    case 'POST recipes/import':
      throw new ApiError(422, 'The demo cannot import recipes. Connect to your Tuis server to import a recipe from a web page.')
  }
  const req = { method, path: parts.join('/'), parts, route, params, body, today, id, now }
  for (const area of AREA_MODULES) {
    const result = area.handle(db.areas[area.key], req, db)
    if (result !== NO_ROUTE) return result
  }
  throw new ApiError(404, `The demo does not support ${method} ${path}.`)
}

let shared: DemoDb | undefined

export function demoTransport(db?: DemoDb): Transport {
  return async <T>(method: Method, path: string, body?: unknown): Promise<T> => {
    // A short wait, so that the loading states show as they do with a server.
    await new Promise((r) => setTimeout(r, 120))
    const copy = body === undefined ? undefined : JSON.parse(JSON.stringify(body))
    return JSON.parse(JSON.stringify(handle(db ?? (shared ??= seed()), method, path, copy) ?? null)) as T
  }
}

/** Start the demo again with the sample data. */
export function resetDemo() {
  shared = seed()
}
