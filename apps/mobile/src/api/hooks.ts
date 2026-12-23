import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import { calculateNextDue } from '@/lib/nextDue'
import { todayIso } from '@/lib/dates'
import { endpoints, type Api } from './endpoints'
import type { MealSlot, ShoppingListWithItems, SnoozeDuration, Task, UpsertMealRequest } from './types'

export function useApi(): Api {
  const transport = useTransport()
  return useMemo(() => endpoints(transport), [transport])
}

export const keys = {
  users: ['users'] as const,
  households: (userId?: number) => ['households', userId ?? 'all'] as const,
  tasks: (hid: number) => ['tasks', hid] as const,
  stats: (hid: number) => ['stats', hid] as const,
  recent: (hid: number) => ['recent', hid] as const,
  shoppingLists: ['shopping', 'lists'] as const,
  shoppingList: (id: number) => ['shopping', 'list', id] as const,
  suggestions: (text: string) => ['shopping', 'suggestions', text] as const,
  meals: (start: string, end: string) => ['meals', start, end] as const,
  mealIngredients: (start: string, end: string) => ['meals', 'ingredients', start, end] as const,
  recipes: (text: string) => ['recipes', 'list', text] as const,
  recipe: (id: number) => ['recipes', 'one', id] as const,
}

function useInvalidate() {
  const client = useQueryClient()
  return (...prefixes: QueryKey[]) => Promise.all(prefixes.map((queryKey) => client.invalidateQueries({ queryKey })))
}

// ---------------------------------------------------------------- People

export function useUsers() {
  const api = useApi()
  return useQuery({ queryKey: keys.users, queryFn: api.users.list })
}

export function useHouseholds(userId: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.households(userId), queryFn: () => api.households.list(userId), enabled: userId !== undefined })
}

// ---------------------------------------------------------------- Chores

export function useTasks(hid: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.tasks(hid ?? 0), queryFn: () => api.tasks.list(hid!), enabled: !!hid })
}

export function useStats(hid: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.stats(hid ?? 0), queryFn: () => api.stats.summary(hid!), enabled: !!hid })
}

export function useRecentCompletions(hid: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.recent(hid ?? 0), queryFn: () => api.stats.recent(hid!), enabled: !!hid })
}

/** Change one task in the cache at once, and put it back if the server refuses. */
function useOptimisticTask(hid: number) {
  const client = useQueryClient()
  return {
    async apply(id: number, change: (task: Task) => Task) {
      const key = keys.tasks(hid)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<Task[]>(key)
      client.setQueryData<Task[]>(key, (tasks) => tasks?.map((t) => (t.id === id ? change(t) : t)))
      return previous
    },
    restore(previous: Task[] | undefined) {
      if (previous) client.setQueryData(keys.tasks(hid), previous)
    },
  }
}

/** The optional details of a completion. A missing completedBy means the current user. */
export type CompletionDetails = {
  date?: string
  completedBy?: number | null
  vendorId?: number | null
  cost?: string
}

/** One at a time, so an undo never reaches the server before the action that it takes back. */
const choreScope = { id: 'chore-action' }

export function useCompleteTask(hid: number, userId: number | undefined) {
  const api = useApi()
  const optimistic = useOptimisticTask(hid)
  const invalidate = useInvalidate()
  return useMutation({
    scope: choreScope,
    mutationFn: ({ task, date, cost, completedBy, vendorId }: { task: Task } & CompletionDetails) =>
      api.tasks.complete(hid, task.id, {
        completedBy: completedBy === undefined ? (userId ?? null) : completedBy,
        completedDate: date,
        vendorId: vendorId ?? null,
        cost: cost?.trim() || null,
      }),
    onMutate: ({ task, date }) => {
      const today = todayIso()
      return optimistic.apply(task.id, (t) => ({ ...t, lastCompleted: date ?? today, nextDue: calculateNextDue(t.frequency, today) }))
    },
    onError: (_e, _v, previous) => optimistic.restore(previous),
    // A completion shows in the service history of the appliance and the job history of the vendor.
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid), keys.recent(hid), ['appliances'], ['vendors']),
  })
}

/** Take back the newest completion of a chore. */
export function useUndoCompletion(hid: number) {
  const api = useApi()
  const optimistic = useOptimisticTask(hid)
  const invalidate = useInvalidate()
  return useMutation({
    scope: choreScope,
    mutationFn: (task: Task) => api.tasks.undoComplete(hid, task.id),
    // A task from before the completion has the old dates. If the task is from after it, the refresh brings them.
    onMutate: (task) => optimistic.apply(task.id, (t) => (task.lastCompleted === todayIso() ? { ...t, lastCompleted: null } : { ...t, lastCompleted: task.lastCompleted, nextDue: task.nextDue })),
    onError: (_e, _v, previous) => optimistic.restore(previous),
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid), keys.recent(hid), ['appliances'], ['vendors']),
  })
}

/** Link chores to an appliance, or unlink them with null. */
export function useLinkChores(hid: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (changes: { id: number; applianceId: number | null }[]) => {
      for (const { id, applianceId } of changes) await api.tasks.update(hid, id, { applianceId })
    },
    onSettled: () => invalidate(keys.tasks(hid), ['appliances']),
  })
}

export function useSnoozeTask(hid: number) {
  const api = useApi()
  const optimistic = useOptimisticTask(hid)
  const invalidate = useInvalidate()
  return useMutation({
    scope: choreScope,
    mutationFn: ({ task, duration }: { task: Task; duration: SnoozeDuration }) => api.tasks.snooze(hid, task.id, duration),
    onMutate: ({ task, duration }) => {
      const days = { '1day': 1, '3days': 3, '1week': 7, '2weeks': 14 }[duration]
      const d = new Date()
      d.setDate(d.getDate() + days)
      return optimistic.apply(task.id, (t) => ({ ...t, nextDue: todayIso(d) }))
    },
    onError: (_e, _v, previous) => optimistic.restore(previous),
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid)),
  })
}

/** Take back a snooze. The task is the one from before it, with the old due date. */
export function useUndoSnooze(hid: number) {
  const api = useApi()
  const optimistic = useOptimisticTask(hid)
  const invalidate = useInvalidate()
  return useMutation({
    scope: choreScope,
    mutationFn: (task: Task) => api.tasks.update(hid, task.id, { nextDue: task.nextDue }),
    onMutate: (task) => optimistic.apply(task.id, (t) => ({ ...t, nextDue: task.nextDue })),
    onError: (_e, _v, previous) => optimistic.restore(previous),
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid)),
  })
}

export type TaskInput = {
  name: string
  area: string
  frequency: string
  assignedDay: string | null
  season: string | null
  notes: string | null
  extendedNotes: string | null
  assignedTo: number | null
  applianceId: number | null
  nextDue: string | null
}

export function useSaveTask(hid: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, input }: { id?: number; input: TaskInput }) => (id ? api.tasks.update(hid, id, input) : api.tasks.create(hid, input)),
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid)),
  })
}

export function useDeleteTask(hid: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api.tasks.remove(hid, id),
    onSettled: () => invalidate(keys.tasks(hid), keys.stats(hid), keys.recent(hid)),
  })
}

// ---------------------------------------------------------------- Shopping

export function useShoppingLists() {
  const api = useApi()
  return useQuery({ queryKey: keys.shoppingLists, queryFn: api.shopping.lists })
}

export function useShoppingList(id: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.shoppingList(id ?? 0), queryFn: () => api.shopping.list(id!), enabled: !!id })
}

export function useSuggestions(text: string) {
  const api = useApi()
  const value = text.trim().toLowerCase()
  return useQuery({ queryKey: keys.suggestions(value), queryFn: () => api.shopping.suggestions(value), enabled: value.length > 0, staleTime: 60_000 })
}

export function useToggleItem(listId: number) {
  const api = useApi()
  const client = useQueryClient()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, checked }: { id: number; checked: boolean }) => api.shopping.updateItem(id, { checked }),
    onMutate: async ({ id, checked }) => {
      const key = keys.shoppingList(listId)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<ShoppingListWithItems>(key)
      client.setQueryData<ShoppingListWithItems>(key, (list) => list && { ...list, items: list.items.map((i) => (i.id === id ? { ...i, checked } : i)) })
      return previous
    },
    onError: (_e, _v, previous) => previous && client.setQueryData(keys.shoppingList(listId), previous),
    onSettled: () => invalidate(keys.shoppingList(listId), keys.shoppingLists),
  })
}

export function useAddItem(listId: number, userId: number | undefined) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ name, quantity }: { name: string; quantity: string | null }) => api.shopping.addItem({ listId, name, quantity, addedBy: userId ?? null }),
    onSettled: () => invalidate(keys.shoppingList(listId), keys.shoppingLists, ['shopping', 'suggestions'], ['meals', 'ingredients']),
  })
}

export function useEditItem(listId: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, name, quantity }: { id: number; name: string; quantity: string | null }) => api.shopping.updateItem(id, { name, quantity }),
    onSettled: () => invalidate(keys.shoppingList(listId), ['meals', 'ingredients']),
  })
}

export function useRemoveItem(listId: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: (id: number) => api.shopping.removeItem(id),
    onSettled: () => invalidate(keys.shoppingList(listId), keys.shoppingLists),
  })
}

export function useClearChecked(listId: number) {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: () => api.shopping.clearChecked(listId),
    onSettled: () => invalidate(keys.shoppingList(listId), keys.shoppingLists),
  })
}

export function useSaveList() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, name, color }: { id?: number; name: string; color: string }) =>
      id ? api.shopping.updateList(id, { name, color }).then(() => ({ success: true as const, id })) : api.shopping.createList({ name, color }),
    onSettled: () => invalidate(['shopping']),
  })
}

export function useDeleteList() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (id: number) => api.shopping.removeList(id), onSettled: () => invalidate(['shopping']) })
}

/** Add many items to a list, one request each, as the web app does. */
export function useAddItems() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async ({ listId, items }: { listId: number; items: { name: string; quantity: string | null }[] }) => {
      for (const item of items) await api.shopping.addItem({ listId, ...item })
    },
    onSettled: () => invalidate(['shopping'], ['meals', 'ingredients']),
  })
}

// ---------------------------------------------------------------- Meals

export function useMeals(start: string, end: string) {
  const api = useApi()
  return useQuery({ queryKey: keys.meals(start, end), queryFn: () => api.meals.range(start, end) })
}

export function useMealIngredients(start: string, end: string, enabled: boolean) {
  const api = useApi()
  return useQuery({ queryKey: keys.mealIngredients(start, end), queryFn: () => api.meals.ingredients(start, end), enabled })
}

export function useSaveMeal() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ date, body }: { date: string; body: UpsertMealRequest }) => api.meals.upsert(date, body),
    onSettled: () => invalidate(['meals']),
  })
}

export function useRemoveMeal() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ date, slot }: { date: string; slot: MealSlot }) => api.meals.remove(date, slot),
    onSettled: () => invalidate(['meals']),
  })
}

// ---------------------------------------------------------------- Recipes

export function useRecipes(text: string) {
  const api = useApi()
  const value = text.trim()
  return useQuery({ queryKey: keys.recipes(value), queryFn: () => api.recipes.list(value || undefined), placeholderData: (previous) => previous })
}

export function useRecipe(id: number | undefined) {
  const api = useApi()
  return useQuery({ queryKey: keys.recipe(id ?? 0), queryFn: () => api.recipes.get(id!), enabled: !!id })
}

export function useSaveRecipe() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Parameters<Api['recipes']['create']>[0] }) =>
      id ? api.recipes.update(id, body).then(() => ({ success: true as const, id })) : api.recipes.create(body),
    onSettled: () => invalidate(['recipes'], ['meals']),
  })
}

export function useDeleteRecipe() {
  const api = useApi()
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (id: number) => api.recipes.remove(id), onSettled: () => invalidate(['recipes'], ['meals']) })
}

export function useImportRecipe() {
  const api = useApi()
  return useMutation({ mutationFn: (url: string) => api.recipes.import(url) })
}
