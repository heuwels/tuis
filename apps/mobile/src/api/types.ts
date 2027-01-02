// API types for the Tuis server. Read from the route handlers in ../../src/app/api.
// Each block lists the endpoints, the status codes and the quirks of the server.

/*
 * ─── Global conventions ──────────────────────────────────────────────────────
 * - All ids are SQLite INTEGER -> JSON number. Path ids are parsed with parseInt();
 *   a non-numeric id becomes NaN and usually yields 404 or an empty result, not 400.
 * - Dates are TEXT. Two formats coexist:
 *     "yyyy-MM-dd"              (nextDue, lastCompleted, completedAt, meal date)
 *     "YYYY-MM-DD HH:MM:SS"     (createdAt/updatedAt from SQLite CURRENT_TIMESTAMP, UTC, no "T"/"Z")
 *     ISO "…T…Z"                (updatedAt after any PUT: new Date().toISOString())
 *   So updatedAt/createdAt are just `string | null`; do not assume one format.
 * - Booleans: only columns declared integer(..., { mode: "boolean" }) come back as
 *   JSON true/false. In this contract that is ONLY shoppingItems.checked
 *   (and googleCalendarSettings.syncEnabled, not covered). No other 0/1 columns here.
 * - REAL columns -> number (servingsMultiplier, recipeIngredients.amount, completions.costAmount).
 * - Every column without .notNull() is nullable in select() output, even ones with a
 *   DB default (e.g. shoppingLists.color, sortOrder, createdAt).
 * - Error body is always { error: string } (ErrorBody), except
 *   GET /api/households/:id/stats/recent-completions which returns [] with 500, and
 *   GET /api/uploads/* which returns plain text "Not found"/"Internal error".
 * - Handlers wrap everything in try/catch -> 500 { error: "Failed to …" }.
 *   A missing/invalid JSON body on a POST/PUT that calls request.json() throws -> 500.
 *   Always send a JSON body (at least {}) on complete/snooze/clear etc.
 * - Create endpoints return 201 { success: true, id }. Update/delete return 200 { success: true }.
 *   No endpoint returns the created/updated row: refetch after writes.
 */
// ════════════════════════════════════════════════════════════════════════════
// Shared
// ════════════════════════════════════════════════════════════════════════════

export interface ErrorBody { error: string }
export interface SuccessBody { success: true }
export interface CreatedBody { success: true; id: number }

// ════════════════════════════════════════════════════════════════════════════
// info / session / pair
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/info                     public
 *   200 InfoResponse | 500 ErrorBody ("Failed to read server info")
 *
 * GET /api/session                  public (browser cookie check)
 *   200 SessionStatusResponse. signedIn is true when no password is set.
 * POST /api/session                 public. Body SessionLoginRequest. Sets httpOnly cookie.
 *   200 SuccessBody | 400 "This server has no password" | 401 "Incorrect password"
 *   | 429 "Too many attempts. Try again later." (rate limited per client key)
 * DELETE /api/session               clears cookie. 200 SuccessBody.
 *
 * POST /api/pair                    public. Body PairRequest.
 *   deviceName: trimmed, max 60 chars, default "Device". Token name = "Device: <deviceName>".
 *   No password on server -> any request gets a token (code/password ignored).
 *   Password set -> needs a valid unused pairing code (8 chars from
 *   "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; spaces/dashes stripped, case-insensitive;
 *   valid 10 min, single use) OR the server password.
 *   201 PairResponse | 401 "The code or password is not correct, or the code has expired"
 *   | 429 "Too many attempts. Try again later." | 500 "Failed to pair device"
 *   Side effect: inserts personal_access_tokens row; marks pairing code used.
 *
 * POST /api/pair/start              browser-only (token -> 403). 201 { code, expiresAt }.
 *   The web Settings page shows this as a QR code. Not callable from the app.
 */
export interface InfoResponse {
  name: "Tuis";
  apiVersion: number; // currently 1 (src/lib/api-version.ts)
  needsSetup: boolean; // true when the users table is empty
  passwordRequired: boolean; // TUIS_PASSWORD is set
  databaseDamaged?: boolean; // the check at the start of the server found damage. Older servers do not send it
}
export interface SessionStatusResponse { passwordRequired: boolean; signedIn: boolean }
export interface SessionLoginRequest { password: string }
export interface PairRequest {
  deviceName?: string;
  code?: string;
  password?: string;
}
export interface PairResponse {
  id: number; // personal_access_tokens.id
  name: string; // "Device: <deviceName>"
  token: string; // "tuis_" + 64 hex. Shown once; store in SecureStore.
  scopes: string[]; // ALL_SCOPES
}
export interface PairStartResponse { code: string; expiresAt: string /* ISO */ }

// ════════════════════════════════════════════════════════════════════════════
// users
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/users                    users:read
 *   200 User[] ordered by name | 500
 * POST /api/users                   users:write. Body CreateUserRequest.
 *   201 CreatedBody | 400 "Name is required" | 500
 * GET /api/users/:id                200 User | 404 "User not found" | 500
 * PUT /api/users/:id                Body UpdateUserRequest.
 *   QUIRK: body is passed straight to db.update().set(body). Send only name/color.
 *   200 SuccessBody | 404 "User not found" | 500
 * DELETE /api/users/:id             200 SuccessBody | 404 | 500
 *   QUIRK: no cleanup of user_households / tasks.assignedTo / completions.completedBy.
 *   UNSURE: with FK enforcement on (better-sqlite3 default), deleting a user who is a
 *   household member probably fails -> 500 "Failed to delete user".
 */
export interface User {
  id: number;
  name: string;
  color: string; // hex, NOT NULL, default "#3b82f6"
  createdAt: string | null;
}
export interface CreateUserRequest { name: string; color?: string /* default "#3b82f6" */ }
export interface UpdateUserRequest { name?: string; color?: string }

// ════════════════════════════════════════════════════════════════════════════
// households
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/households[?userId=N]    users:read
 *   With userId: households the user is a member of (inner join user_households).
 *   Without: all households. Same shape either way. 200 Household[] | 500
 * POST /api/households              users:write. Body CreateHouseholdRequest.
 *   If userId given, also inserts user_households { role: "owner" }.
 *   201 CreatedBody | 400 "Name is required" | 500
 * GET /api/households/:householdId  200 Household | 404 "Household not found" | 500
 * PUT /api/households/:householdId  Body { name }. 200 SuccessBody | 400 "Name is required" | 500
 *   QUIRK: no 404 when the id does not exist (still 200).
 * DELETE /api/households/:householdId  200 SuccessBody | 500
 *   Side effects: deletes completions + task_calendar_events for its tasks, then quotes,
 *   vendors, appliances, tasks, memberships, household. Does NOT delete Google Calendar
 *   events remotely. Does NOT touch shopping/meals/recipes (they are global).
 *
 * GET /api/households/:householdId/members     users:read
 *   200 HouseholdMember[] | 500
 * POST /api/households/:householdId/members    users:write. Body AddMemberRequest.
 *   201 SuccessBody (no id) | 400 "userId is required"
 *   | 409 "User is already a member of this household" | 500
 * DELETE /api/households/:householdId/members?userId=N
 *   200 SuccessBody | 400 "userId query param is required"
 *   | 400 "Cannot remove the last member of a household"
 *   | 400 "Cannot remove the last owner. Promote another member to owner first." | 500
 *   No endpoint changes a member's role.
 */
export interface Household {
  id: number;
  name: string;
  createdAt: string | null;
}
export interface CreateHouseholdRequest { name: string; userId?: number /* becomes owner */ }
export interface UpdateHouseholdRequest { name: string }
export type HouseholdRole = "owner" | "member"; // stored as free text
export interface HouseholdMember {
  id: number; // users.id
  name: string;
  color: string;
  role: string; // "owner" | "member" in practice
}
export interface AddMemberRequest { userId: number; role?: HouseholdRole /* default "member" */ }

// ════════════════════════════════════════════════════════════════════════════
// tasks (chores)
// ════════════════════════════════════════════════════════════════════════════
/**
 * Household-scoped (USE THESE; the web pages call only these):
 *
 * GET  /api/households/:householdId/tasks               tasks:read
 *   200 Task[] where householdId matches, ORDER BY nextDue DESC (NULLs last). | 500
 *   No query params, no filtering, no join to users/appliances.
 *
 * POST /api/households/:householdId/tasks               tasks:write. Body CreateTaskRequest.
 *   201 CreatedBody | 400 "Name, area, and frequency are required" | 500
 *   Empty strings for optional fields are stored as null.
 *   QUIRK: extendedNotes and assignedTo are IGNORED on create (TaskForm sends them,
 *   they are silently dropped). Send a PUT after create to set them.
 *   QUIRK: nextDue is not computed. Omit it and the task has nextDue = null
 *   (dashboard treats it as "As Needed").
 *   Side effect: syncTask() -> Google Calendar (fire-and-forget, see below).
 *
 * GET  /api/households/:householdId/tasks/:id           200 Task | 404 "Task not found" | 500
 *
 * PUT  /api/households/:householdId/tasks/:id           Body UpdateTaskRequest (partial).
 *   Only keys present (!== undefined) are written; updatedAt = now (ISO).
 *   No validation; "" is stored as "" (TaskForm sends "" for blank fields, so
 *   assignedDay/season/notes/extendedNotes/nextDue may be "" not null). Treat "" as null.
 *   200 SuccessBody | 404 "Task not found" (id not in household) | 500
 *   Side effect: syncTask().
 *
 * DELETE /api/households/:householdId/tasks/:id
 *   200 SuccessBody | 404 "Task not found" | 500
 *   Side effects: deletes Google Calendar events + task_calendar_events rows,
 *   deletes all completions of the task, then the task.
 *
 * POST /api/households/:householdId/tasks/:id/complete  Body CompleteTaskRequest (send {} minimum).
 *   200 CompleteTaskResponse | 404 "Task not found" | 500 "Failed to complete task"
 *   Side effects:
 *     1. INSERT completions { taskId, completedAt: completedDate ?? today (server local,
 *        yyyy-MM-dd), completedBy, vendorId, cost } (cost goes to the TEXT `cost`
 *        column; costAmount is NOT set).
 *     2. UPDATE task: lastCompleted = completedDate, nextDue = calculateNextDue(frequency, NOW),
 *        updatedAt = now. nextDue is ALWAYS computed from today, even for backdated
 *        completions. Unknown/ad-hoc frequency -> nextDue = null.
 *     3. syncTask().
 *   No validation that completedDate is not in the future (the UI blocks it).
 *
 * DELETE /api/households/:householdId/tasks/:id/complete
 *   Undoes the newest completion, with its exact repeats, and puts lastCompleted and nextDue back.
 *   200 UndoCompletionResponse | 404 "Task not found" | 409 no completion | 500. Side effect: syncTask().
 *
 * POST /api/households/:householdId/tasks/:id/snooze    Body SnoozeTaskRequest.
 *   nextDue = today + duration (server local), updatedAt = now. lastCompleted unchanged.
 *   No completion row. Unknown/missing duration -> 1 day.
 *   200 SnoozeTaskResponse | 404 "Task not found" | 500. Side effect: syncTask().
 *
 * calculateNextDue (src/lib/tasks/next-due.ts), case-insensitive, trimmed:
 *   daily +1d, twice-weekly +3d, weekly +1w, "weekly (ad-hoc)" +1w, bi-weekly +2w,
 *   fortnightly +2w, monthly +1M, quarterly +3M, bi-annually +6M, annual/annually +12M,
 *   anything else -> null.
 *
 * Google Calendar syncTask (src/lib/calendar): runs only if calendar is connected and
 *   syncEnabled, frequency is one of Bi-Weekly, Fortnightly, Monthly, Quarterly,
 *   Bi-Annually, Annual (case-insensitive), and nextDue is set. Creates or moves one
 *   all-day event per task. Errors are logged, never returned to the client.
 *
 * Legacy un-scoped routes (same handlers otherwise, same request/response shapes):
 *   GET    /api/tasks                 ALL tasks of ALL households (and householdId=null).
 *   POST   /api/tasks                 creates with householdId = NULL -> invisible to every
 *                                     household route. Do not use.
 *   GET/PUT/DELETE /api/tasks/:id     no household check. DELETE returns 404 only via
 *                                     result.changes after completions/calendar cleanup ran.
 *   POST   /api/tasks/:id/complete    no household check; otherwise identical.
 *   POST   /api/tasks/:id/snooze      no household check; otherwise identical.
 *   Nothing in src/app/**\/page.tsx or src/components/** calls /api/tasks* any more.
 *   Chores page (/tasks), dashboard, CompleteButton, SnoozeButton, CompletionDetailsDialog,
 *   TaskForm, DeleteTaskDialog all call /api/households/:householdId/tasks/... .
 *   (MCP and seed code may still use the legacy routes; not checked.)
 */
export interface Task {
  id: number;
  name: string;
  area: string; // free text; UI list in TASK_AREAS
  frequency: string; // free text; UI list in TASK_FREQUENCIES
  assignedDay: string | null; // free text e.g. "Monday", "As needed"
  season: string | null; // free text e.g. "All", "Spring"
  notes: string | null; // short summary
  extendedNotes: string | null; // Markdown
  assignedTo: number | null; // users.id
  applianceId: number | null;
  householdId: number | null;
  lastCompleted: string | null; // yyyy-MM-dd
  nextDue: string | null; // yyyy-MM-dd ("" possible after a web PUT)
  createdAt: string | null;
  updatedAt: string | null;
}
export interface CreateTaskRequest {
  name: string;
  area: string;
  frequency: string;
  assignedDay?: string | null;
  season?: string | null;
  notes?: string | null;
  nextDue?: string | null; // yyyy-MM-dd
  applianceId?: number | null;
  // extendedNotes / assignedTo: accepted by TypeScript, ignored by the server on create.
}
export interface UpdateTaskRequest {
  name?: string;
  area?: string;
  frequency?: string;
  assignedDay?: string | null;
  season?: string | null;
  notes?: string | null;
  extendedNotes?: string | null;
  assignedTo?: number | null;
  applianceId?: number | null;
  nextDue?: string | null;
}
export interface CompleteTaskRequest {
  completedDate?: string; // yyyy-MM-dd; default server today
  completedBy?: number | null; // current user id
  vendorId?: number | null;
  cost?: string | null; // free text, stored in completions.cost
}
export interface CompleteTaskResponse {
  success: true;
  lastCompleted: string; // yyyy-MM-dd
  nextDue: string | null;
}
export interface UndoCompletionResponse {
  success: true;
  lastCompleted: string | null;
  nextDue: string | null;
  undone: number; // rows removed: the newest completion and its exact repeats
}
export type SnoozeDuration = "1day" | "3days" | "1week" | "2weeks";
export interface SnoozeTaskRequest { duration: SnoozeDuration }
export interface SnoozeTaskResponse { success: true; nextDue: string /* yyyy-MM-dd */ }

// ════════════════════════════════════════════════════════════════════════════
// stats
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/households/:householdId/stats                  stats:read
 *   200 StatsResponse | 500 "Failed to fetch stats"
 *   Dates use server local time. Week starts Monday.
 *   overdueTasks: nextDue < today AND frequency != 'Daily' (case-sensitive compare).
 *   tasksDueSoon: today <= nextDue <= today+7 AND frequency != 'Daily'.
 *   completionsThisWeek/Month: completedAt >= week/month start (string compare).
 *   completionsByDay: last 30 days, grouped by the raw completedAt string, ascending.
 *   completionsByArea, mostCompletedTasks (top 10): this calendar month.
 *
 * GET /api/households/:householdId/stats/recent-completions   stats:read
 *   200 RecentCompletion[]: completions since Monday of this week, newest first, max 30.
 *   500 -> body is [] (not ErrorBody).
 *
 * Legacy: GET /api/stats and GET /api/stats/recent-completions return the same shapes but
 * across ALL tasks/households (no household filter; /api/stats counts completions without
 * joining tasks). Not called by any page now (dashboard StatsRow, RecentCompletions and
 * /stats page use the household routes).
 */
export interface StatsResponse {
  totalTasks: number;
  overdueTasks: number;
  tasksDueSoon: number;
  completionsThisWeek: number;
  completionsThisMonth: number;
  completionsByDay: { date: string; count: number }[];
  completionsByArea: { area: string; count: number }[];
  mostCompletedTasks: { taskId: number; taskName: string; area: string; count: number }[];
}
export interface RecentCompletion {
  id: number; // completions.id
  taskId: number;
  taskName: string;
  area: string;
  completedAt: string; // usually yyyy-MM-dd; UI splits on "T" defensively
  completedBy: number | null;
  completedByName: string | null; // left join users
}

// ════════════════════════════════════════════════════════════════════════════
// shopping  (GLOBAL: not household-scoped, no householdId column)
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/shopping/lists                 shopping:read
 *   200 ShoppingListSummary[] ordered by sortOrder, createdAt | 500
 * POST /api/shopping/lists                Body CreateShoppingListRequest.
 *   201 CreatedBody | 400 "Name is required" | 500
 * GET /api/shopping/lists/:id             200 ShoppingListWithItems (items ordered by
 *   sortOrder, createdAt; checked items are NOT sorted last server-side) | 404 "List not found" | 500
 * PUT /api/shopping/lists/:id             Body UpdateShoppingListRequest.
 *   QUIRK: body is spread into .set({...body, updatedAt}). Send only name/color/sortOrder.
 *   200 SuccessBody | 404 "List not found" | 500
 * DELETE /api/shopping/lists/:id          200 SuccessBody | 404 | 500
 *   Items go via ON DELETE CASCADE (table DDL). UNSURE: relies on FK enforcement being
 *   on (better-sqlite3 default); no explicit PRAGMA in src/lib/db/index.ts.
 *
 * POST /api/shopping/items                Body CreateShoppingItemRequest.
 *   201 CreatedBody | 200 if clientId is already saved | 400 "listId and name are required" | 404 | 500
 *   name is trimmed. Side effect: upserts item_history (lowercased name, useCount+1,
 *   lastUsed=now) for suggestions. No duplicate check: adding "milk" twice gives two rows.
 * PUT /api/shopping/items/:id             Body UpdateShoppingItemRequest.
 *   QUIRK: body passed straight to .set(body). Web sends only { checked }.
 *   200 SuccessBody | 404 "Item not found" | 500
 * DELETE /api/shopping/items/:id          200 SuccessBody | 404 "Item not found" | 500
 * POST /api/shopping/items/clear          Body { listId }. Deletes checked items of that list.
 *   200 ClearCheckedResponse | 400 "listId is required" | 500
 * GET /api/shopping/suggestions?q=text    200 string[] (max 10, lowercased names,
 *   substring match, by useCount desc then lastUsed desc). q empty -> []. | 500
 */
export interface ShoppingList {
  id: number;
  name: string;
  color: string | null; // hex; default "#3b82f6"
  sortOrder: number | null; // default 0; no UI to reorder
  createdAt: string | null;
  updatedAt: string | null;
}
export interface ShoppingListSummary extends ShoppingList {
  itemCount: number; // count of items (0 for empty list)
  checkedCount: number; // UNSURE: typed sql<number>; SQLite SUM of CASE gives 0 for empty
  // lists via the left join, but the web client defensively treats both as nullable.
}
export interface ShoppingItem {
  id: number;
  listId: number;
  name: string;
  quantity: string | null; // free text e.g. "2", "500g"
  checked: boolean | null; // mode:"boolean" -> JSON true/false; default false
  sortOrder: number | null;
  addedBy: number | null; // users.id; web never sends it
  createdAt: string | null;
}
export interface ShoppingListWithItems extends ShoppingList {
  items: ShoppingItem[];
}
export interface CreateShoppingListRequest { name: string; color?: ShoppingListColor | string /* default "#3b82f6" */ }
export interface UpdateShoppingListRequest { name?: string; color?: string; sortOrder?: number }
export interface CreateShoppingItemRequest { listId: number; name: string; quantity?: string | null; addedBy?: number | null; /** The server saves one item for each ID. */ clientId?: string }
export interface UpdateShoppingItemRequest { checked?: boolean; name?: string; quantity?: string | null; sortOrder?: number }
export interface ClearCheckedRequest { listId: number }
export interface ClearCheckedResponse { success: true; deleted: number /* rows removed */ }
export type ShoppingSuggestionsResponse = string[];

// ════════════════════════════════════════════════════════════════════════════
// meals  (GLOBAL: not household-scoped)
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/meals?start=yyyy-MM-dd&end=yyyy-MM-dd        meals:read
 *   Inclusive range (string compare). 200 MealPlanEntry[] ordered by date.
 *   400 "start and end dates are required" | 500
 *   Multiple rows per date (one per slot). Order within a date is unspecified.
 *
 * GET /api/meals/:date                  200 MealPlanDayEntry[] ([] if none) | 500
 *   Raw meal_plan rows; rows with recipeId also get `recipe` (full recipe + ingredients).
 *   NOT called by the current web UI.
 *
 * PUT /api/meals/:date                  meals:write. Body UpsertMealRequest.
 *   Upsert by (date, slot). Full replace of the slot: missing recipeId/customMeal/notes
 *   become null; servingsMultiplier defaults to 1. No validation of slot value or that
 *   either recipeId or customMeal is set. No unique index on (date, slot).
 *   200 SuccessBody | 500
 *
 * DELETE /api/meals/:date[?slot=side|main|dessert]
 *   With slot: deletes that slot. Without: deletes ALL slots of that date.
 *   200 SuccessBody (even when nothing matched) | 500
 *
 * GET /api/meals/ingredients?start=&end=   meals:read
 *   200 MealIngredientsResponse | 400 "start and end dates are required" | 500
 *   Sums each recipe's ingredients x servingsMultiplier per planned occurrence.
 *   Structured (amount+unit) entries are converted within a unit group
 *   (g/kg, mL/L, tsp/tbsp/cup, whole) and shown in the best unit. Legacy entries (no
 *   amount or unit) are joined as "qty + qty" with amount/unit null. One name can yield
 *   several rows (one per unit group plus one legacy row).
 *   onList: lowercased names that match an UNCHECKED item on ANY shopping list.
 *   Read only. "Add to shopping list" is the client posting each selected ingredient to
 *   POST /api/shopping/items with quantity = displayQuantity.
 */
export const MEAL_SLOTS = ["side", "main", "dessert"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export interface MealPlanRow {
  id: number;
  date: string; // yyyy-MM-dd
  slot: string; // MealSlot in practice; NOT NULL default "main"
  recipeId: number | null;
  servingsMultiplier: number | null; // REAL, default 1
  customMeal: string | null;
  notes: string | null;
  createdAt: string | null;
}
export interface MealPlanEntry extends MealPlanRow {
  recipeName: string | null; // left join recipes
  recipePrepTime: number | null; // minutes
  recipeCookTime: number | null; // minutes
  recipeImageUrl: string | null; // storage key or http(s) URL; see resolveFileUrl
}
export type MealPlanDayEntry =
  | MealPlanRow // recipeId null
  | (MealPlanRow & { recipe: RecipeWithIngredients }); // UNSURE edge: if the recipe row
// is missing, `recipe` is just { ingredients: [] }.

export interface UpsertMealRequest {
  slot?: MealSlot; // default "main"
  recipeId?: number | null;
  servingsMultiplier?: number; // web: 0.5 | 1 | 1.5 | 2
  customMeal?: string | null;
  notes?: string | null;
}
export interface AggregatedIngredient {
  name: string; // first-seen casing
  amount: number | null;
  unit: IngredientUnit | null;
  displayQuantity: string; // e.g. "1.5kg", "1/2 cup", "3", "" (legacy with no qty)
}
export interface MealIngredientsResponse { ingredients: AggregatedIngredient[]; onList: string[] /* lowercased */ }

// ════════════════════════════════════════════════════════════════════════════
// recipes  (GLOBAL: not household-scoped)
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/recipes[?q=text]             recipes:read
 *   200 Recipe[] (no ingredients) ordered by updatedAt DESC. q = SQL LIKE %q% on name. | 500
 *   No category filter param.
 * POST /api/recipes                     recipes:write. Body RecipeWriteRequest.
 *   201 CreatedBody | 400 "Name is required" | 500
 *   For each ingredient with a name (others skipped; sortOrder = array index):
 *     amount = Number(amount) (NaN -> null), unit = unit || null,
 *     quantity = amount&&unit ? formatIngredient(amount, unit) : (quantity || null).
 *   Falsy prepTime/cookTime/servings (incl. 0) -> null. category default "main".
 * GET /api/recipes/:id                  200 RecipeWithIngredients (ingredients by sortOrder)
 *   | 404 "Recipe not found" | 500
 * PUT /api/recipes/:id                  Body RecipeWriteRequest.
 *   FULL replace of recipe fields: omitted description/instructions/times/servings/imageUrl
 *   become null, category becomes "main". name omitted -> unchanged (Drizzle skips undefined).
 *   ingredients omitted -> unchanged; ingredients present -> all deleted and re-inserted
 *   (ingredient ids change). updatedAt = now.
 *   200 SuccessBody | 404 "Recipe not found" | 500
 * DELETE /api/recipes/:id               200 SuccessBody | 404 | 500
 *   Side effects: meal_plan rows using it get recipeId = null (they keep customMeal,
 *   which is usually null -> an empty slot entry). Ingredients removed via ON DELETE
 *   CASCADE (same FK caveat as shopping). Uploaded image file is NOT deleted.
 *
 * POST /api/recipes/import              recipes:write. Body { url }.
 *   Fetches the page (15 s timeout) and parses schema.org Recipe JSON-LD. Does NOT save.
 *   The client shows the result in the recipe form, then POSTs /api/recipes.
 *   200 ScrapedRecipe | 400 "URL is required" | "Invalid URL format" | "URL must use HTTP or HTTPS"
 *   | 422 { error: <message> } for any fetch/parse failure, e.g.
 *     "Request timed out while fetching the recipe page", "Failed to fetch URL: HTTP 403",
 *     "No recipe data found on this page. The site may not include structured recipe data."
 *   Anything thrown in the handler (even non-scrape errors) becomes 422, not 500.
 */
export type RecipeCategory = "main" | "side" | "dessert"; // free text in DB, default "main"

export interface Recipe {
  id: number;
  name: string;
  description: string | null;
  instructions: string | null; // newline-separated steps (UI splits on \n)
  prepTime: number | null; // minutes
  cookTime: number | null; // minutes
  servings: number | null;
  category: string | null; // RecipeCategory in practice
  imageUrl: string | null; // storage key ("recipes/123-abcd.jpg") OR external http(s) URL
  createdAt: string | null;
  updatedAt: string | null;
}
export interface RecipeIngredient {
  id: number;
  recipeId: number;
  name: string;
  quantity: string | null; // display string; for structured rows = formatIngredient(amount, unit)
  amount: number | null; // REAL
  unit: string | null; // IngredientUnit in practice; legacy rows may be null
  section: string | null; // group heading, e.g. "For the sauce"
  sortOrder: number | null;
}
export interface RecipeWithIngredients extends Recipe {
  ingredients: RecipeIngredient[];
  /** The prep steps. A server older than December 2026 sends none. */
  reminders?: RecipeReminder[];
}
/**
 * A prep step of a recipe ("Take the beef out of the freezer"). When the
 * recipe is on the meal plan, the app reminds the household daysBefore days
 * before the meal, at time (HH:MM, the time of the device).
 */
export interface RecipeReminder {
  id: number;
  text: string;
  daysBefore: number; // 0 to 14
  time: string; // HH:MM, 24-hour
}
export interface RecipeReminderInput {
  text: string;
  daysBefore: number;
  time: string;
}
export interface RecipeIngredientInput {
  name: string;
  amount?: number | string | null;
  unit?: IngredientUnit | null;
  quantity?: string | null; // legacy free text, used only when amount/unit missing
  section?: string | null;
}
export interface RecipeWriteRequest {
  name: string; // required on POST
  description?: string | null;
  instructions?: string | null;
  prepTime?: number | null;
  cookTime?: number | null;
  servings?: number | null;
  category?: RecipeCategory;
  imageUrl?: string | null; // upload key or http(s) URL
  ingredients?: RecipeIngredientInput[];
  /** Omitted -> the saved steps stay. Present -> they replace the saved steps. Max 10. */
  reminders?: RecipeReminderInput[];
}
export interface ImportRecipeRequest { url: string }
export interface ScrapedIngredient {
  name: string;
  amount: number | null;
  unit: IngredientUnit | null;
  raw: string; // original line; web form uses it as legacy quantity when unparsed
}
export interface ScrapedRecipe {
  name: string; // "Untitled Recipe" if missing
  description: string | null;
  instructions: string | null;
  prepTime: number | null; // minutes (from ISO 8601 duration)
  cookTime: number | null;
  servings: number | null;
  imageUrl: string | null; // external URL (not downloaded)
  ingredients: ScrapedIngredient[];
  sourceUrl: string; // not stored anywhere on save
}

// ════════════════════════════════════════════════════════════════════════════
// uploads (recipe images)
// ════════════════════════════════════════════════════════════════════════════
/**
 * POST /api/uploads                     any valid token. multipart/form-data:
 *   file: File (image/jpeg|png|webp|gif or application/pdf, max MAX_UPLOAD_SIZE_MB, default 10)
 *   category: string (web recipe form sends "recipes"; default "general")
 *   The file extension (from the file NAME) must be .jpg/.jpeg/.png/.webp/.gif/.pdf, or put()
 *   throws -> 500 "Upload failed". Give the RN FormData part a name with an extension.
 *   200 (not 201) UploadResponse | 400 "No file provided" | "File type not allowed: <type>"
 *   | "File exceeds maximum size of <n>MB" | 500 "Upload failed"
 *   Stored at <dataDir>/uploads/<category>/<Date.now()>-<8 hex><ext>.
 *   The web form saves `key` (NOT url) into recipe.imageUrl.
 *
 * GET /api/uploads/<key...>             any valid token (see auth note above).
 *   200 binary, Content-Type by extension, Cache-Control: public, max-age=31536000, immutable
 *   400 { error: "Invalid path" } when key contains ".." | 404 text "Not found" | 500 text
 *
 * Image URL rule (src/lib/file-url.ts resolveFileUrl):
 *   null/""                 -> no image
 *   starts with http(s)://  -> use as-is (imported recipes keep the remote URL)
 *   otherwise (a key)       -> `${serverBaseUrl}/api/uploads/${key}`
 *   The web uses a relative path; the app must prefix the paired server's base URL.
 *   Applies to recipes.imageUrl and meals' recipeImageUrl.
 */
export interface UploadResponse {
  key: string; // e.g. "recipes/1734300000000-1a2b3c4d.jpg"
  url: string; // "/api/uploads/<key>" (relative)
}
export function resolveFileUrl(baseUrl: string, keyOrUrl: string | null | undefined): string | null {
  if (!keyOrUrl) return null;
  if (keyOrUrl.startsWith("http://") || keyOrUrl.startsWith("https://")) return keyOrUrl;
  return `${baseUrl.replace(/\/$/, "")}/api/uploads/${keyOrUrl}`;
}

// ════════════════════════════════════════════════════════════════════════════
// Allowed values used by the web UI (none are enforced server-side)
// ════════════════════════════════════════════════════════════════════════════
/** TaskForm AREAS (src/components/tasks/TaskForm.tsx). DB is free text. */
export const TASK_AREAS = [
  "Kitchen", "Bathroom", "Bedrooms", "Lounge", "Living room",
  "Whole house", "Garden", "Exterior", "Interior", "Laundry",
] as const;
/** TaskForm FREQUENCIES. next-due also knows "Twice-weekly", "Fortnightly", "Annually". */
export const TASK_FREQUENCIES = [
  "Daily", "Weekly", "Weekly (Ad-hoc)", "Bi-Weekly", "Monthly", "Quarterly", "Bi-Annually", "Annual",
] as const;
/** Frequencies that sync to Google Calendar. */
export const CALENDAR_SYNC_FREQUENCIES = [
  "Bi-Weekly", "Fortnightly", "Monthly", "Quarterly", "Bi-Annually", "Annual",
] as const;
export const SNOOZE_OPTIONS: { label: string; value: SnoozeDuration }[] = [
  { label: "1 day", value: "1day" },
  { label: "3 days", value: "3days" },
  { label: "1 week", value: "1week" },
  { label: "2 weeks", value: "2weeks" },
];
/** ListForm COLORS (src/components/shopping/ListForm.tsx). Server accepts any string. */
export const SHOPPING_LIST_COLORS = [
  "#3b82f6", "#ef4444", "#22c55e", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4", "#f97316",
] as const;
export type ShoppingListColor = (typeof SHOPPING_LIST_COLORS)[number];
/** src/lib/ingredients.ts UNITS. Groups: weight g/kg, metricVolume mL/L, cookingVolume tsp/tbsp/cup, countable whole. */
export const INGREDIENT_UNITS = ["g", "kg", "mL", "L", "cup", "tbsp", "tsp", "whole"] as const;
export type IngredientUnit = (typeof INGREDIENT_UNITS)[number];
/** RecipePicker scale when adding to the plan -> servingsMultiplier. */
export const MEAL_PLAN_SCALE_OPTIONS = [0.5, 1, 1.5, 2] as const;
/** RecipeDetail view-only scaling (not saved). */
export const RECIPE_DETAIL_SCALE_OPTIONS = [0.25, 0.5, 1, 1.25, 1.5, 2] as const;

// ════════════════════════════════════════════════════════════════════════════
// reminders  (household)
// ════════════════════════════════════════════════════════════════════════════
/**
 * GET /api/households/:id/reminders?from=YYYY-MM-DD&days=14   any token
 *   The facts that the app turns into notifications on the device. Each area
 *   that the token cannot read is null. from = the date on the device; days 1..60.
 *   mealPrep: the steps whose time is in [from, to], sorted by `at`.
 *   chores: every chore of the household with nextDue <= to (the late ones too).
 *   houseDates: rego, insurance and warranty dates in [from, to + 90 days].
 *   200 Upcoming | 400 bad from/days | 404 on a server older than December 2026
 */
export interface MealPrepReminder {
  id: string;
  mealDate: string;
  slot: string;
  recipeId: number;
  recipeName: string;
  text: string;
  at: string; // YYYY-MM-DDTHH:MM, local time
}
export interface ChoreDue {
  id: number;
  name: string;
  area: string;
  nextDue: string;
  assignedTo: number | null;
}
export type HouseDateKind = "rego" | "insurance" | "vehicle-warranty" | "appliance-warranty" | "recurring";
export interface HouseDate {
  id: string;
  kind: HouseDateKind;
  title: string;
  date: string;
  leadDays?: number[]; // days before to remind; missing: the device decides
}
export interface Upcoming {
  from: string;
  to: string;
  mealPrep: MealPrepReminder[] | null;
  chores: ChoreDue[] | null;
  houseDates: HouseDate[] | null;
}
