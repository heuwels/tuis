import type { Transport } from './http'
import type {
  ClearCheckedResponse,
  CompleteTaskRequest,
  CompleteTaskResponse,
  UndoCompletionResponse,
  CreatedBody,
  CreateShoppingItemRequest,
  CreateShoppingListRequest,
  CreateTaskRequest,
  Household,
  HouseholdMember,
  InfoResponse,
  MealIngredientsResponse,
  MealPlanEntry,
  MealSlot,
  Recipe,
  RecipeWithIngredients,
  RecipeWriteRequest,
  RecentCompletion,
  ScrapedRecipe,
  ShoppingListSummary,
  ShoppingListWithItems,
  SnoozeDuration,
  SnoozeTaskResponse,
  StatsResponse,
  SuccessBody,
  Task,
  UpdateShoppingItemRequest,
  UpdateShoppingListRequest,
  UpdateTaskRequest,
  UpsertMealRequest,
  Upcoming,
  User,
} from './types'

const q = (params: Record<string, string | number | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string | number][]
  return entries.length ? `?${entries.map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join('&')}` : ''
}

/** Every API call that the app makes. */
export function endpoints(t: Transport) {
  const h = (householdId: number) => `/api/households/${householdId}`
  return {
    info: () => t<InfoResponse>('GET', '/api/info'),
    users: {
      list: () => t<User[]>('GET', '/api/users'),
      create: (body: { name: string; color?: string }) => t<CreatedBody>('POST', '/api/users', body),
    },
    households: {
      list: (userId?: number) => t<Household[]>('GET', `/api/households${q({ userId })}`),
      create: (body: { name: string; userId?: number }) => t<CreatedBody>('POST', '/api/households', body),
      members: (householdId: number) => t<HouseholdMember[]>('GET', `${h(householdId)}/members`),
    },
    tasks: {
      list: (householdId: number) => t<Task[]>('GET', `${h(householdId)}/tasks`),
      get: (householdId: number, id: number) => t<Task>('GET', `${h(householdId)}/tasks/${id}`),
      create: (householdId: number, body: CreateTaskRequest & { assignedTo?: number | null; extendedNotes?: string | null }) => t<CreatedBody>('POST', `${h(householdId)}/tasks`, body),
      update: (householdId: number, id: number, body: UpdateTaskRequest) => t<SuccessBody>('PUT', `${h(householdId)}/tasks/${id}`, body),
      remove: (householdId: number, id: number) => t<SuccessBody>('DELETE', `${h(householdId)}/tasks/${id}`),
      complete: (householdId: number, id: number, body: CompleteTaskRequest) => t<CompleteTaskResponse>('POST', `${h(householdId)}/tasks/${id}/complete`, body),
      undoComplete: (householdId: number, id: number) => t<UndoCompletionResponse>('DELETE', `${h(householdId)}/tasks/${id}/complete`),
      snooze: (householdId: number, id: number, duration: SnoozeDuration) => t<SnoozeTaskResponse>('POST', `${h(householdId)}/tasks/${id}/snooze`, { duration }),
    },
    reminders: {
      upcoming: (householdId: number, from: string, days: number) => t<Upcoming>('GET', `${h(householdId)}/reminders${q({ from, days })}`),
    },
    stats: {
      summary: (householdId: number) => t<StatsResponse>('GET', `${h(householdId)}/stats`),
      recent: (householdId: number) => t<RecentCompletion[]>('GET', `${h(householdId)}/stats/recent-completions`),
    },
    shopping: {
      lists: () => t<ShoppingListSummary[]>('GET', '/api/shopping/lists'),
      list: (id: number) => t<ShoppingListWithItems>('GET', `/api/shopping/lists/${id}`),
      createList: (body: CreateShoppingListRequest) => t<CreatedBody>('POST', '/api/shopping/lists', body),
      updateList: (id: number, body: UpdateShoppingListRequest) => t<SuccessBody>('PUT', `/api/shopping/lists/${id}`, body),
      removeList: (id: number) => t<SuccessBody>('DELETE', `/api/shopping/lists/${id}`),
      addItem: (body: CreateShoppingItemRequest) => t<CreatedBody>('POST', '/api/shopping/items', body),
      updateItem: (id: number, body: UpdateShoppingItemRequest) => t<SuccessBody>('PUT', `/api/shopping/items/${id}`, body),
      removeItem: (id: number) => t<SuccessBody>('DELETE', `/api/shopping/items/${id}`),
      clearChecked: (listId: number) => t<ClearCheckedResponse>('POST', '/api/shopping/items/clear', { listId }),
      suggestions: (text: string) => t<string[]>('GET', `/api/shopping/suggestions${q({ q: text })}`),
    },
    meals: {
      range: (start: string, end: string) => t<MealPlanEntry[]>('GET', `/api/meals${q({ start, end })}`),
      upsert: (date: string, body: UpsertMealRequest) => t<SuccessBody>('PUT', `/api/meals/${date}`, body),
      remove: (date: string, slot: MealSlot) => t<SuccessBody>('DELETE', `/api/meals/${date}${q({ slot })}`),
      ingredients: (start: string, end: string) => t<MealIngredientsResponse>('GET', `/api/meals/ingredients${q({ start, end })}`),
    },
    recipes: {
      list: (text?: string) => t<Recipe[]>('GET', `/api/recipes${q({ q: text })}`),
      get: (id: number) => t<RecipeWithIngredients>('GET', `/api/recipes/${id}`),
      create: (body: RecipeWriteRequest) => t<CreatedBody>('POST', '/api/recipes', body),
      update: (id: number, body: RecipeWriteRequest) => t<SuccessBody>('PUT', `/api/recipes/${id}`, body),
      remove: (id: number) => t<SuccessBody>('DELETE', `/api/recipes/${id}`),
      import: (url: string) => t<ScrapedRecipe>('POST', '/api/recipes/import', { url }),
    },
  }
}

export type Api = ReturnType<typeof endpoints>
