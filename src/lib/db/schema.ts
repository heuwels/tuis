import { primaryKey, sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";
import type { CostKind, Outcome, PeriodUnit } from "@/lib/finance/recurring";

export const households = sqliteTable("households", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").notNull().default("#3b82f6"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const userHouseholds = sqliteTable("user_households", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id),
  householdId: integer("household_id")
    .notNull()
    .references(() => households.id),
  role: text("role").notNull().default("member"), // owner, member
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  area: text("area").notNull(),
  frequency: text("frequency").notNull(),
  assignedDay: text("assigned_day"),
  season: text("season"),
  notes: text("notes"),
  extendedNotes: text("extended_notes"),
  assignedTo: integer("assigned_to").references(() => users.id),
  applianceId: integer("appliance_id"),
  householdId: integer("household_id").references(() => households.id),
  lastCompleted: text("last_completed"),
  nextDue: text("next_due"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const completions = sqliteTable("completions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id),
  completedAt: text("completed_at").notNull(),
  completedBy: integer("completed_by").references(() => users.id),
  vendorId: integer("vendor_id"),
  cost: text("cost"),
  costAmount: real("cost_amount"),
  /** The dates of the chore before this completion, to undo it. */
  previous: text("previous", { mode: "json" }).$type<{ lastCompleted: string | null; nextDue: string | null }>(),
});

export const googleCalendarSettings = sqliteTable("google_calendar_settings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token").notNull(),
  tokenExpiry: text("token_expiry").notNull(),
  calendarId: text("calendar_id").default("primary"),
  connectedEmail: text("connected_email").notNull(),
  syncEnabled: integer("sync_enabled", { mode: "boolean" }).default(true),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const taskCalendarEvents = sqliteTable("task_calendar_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id),
  googleEventId: text("google_event_id").notNull(),
  eventDate: text("event_date").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const shoppingLists = sqliteTable("shopping_lists", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  color: text("color").default("#3b82f6"),
  sortOrder: integer("sort_order").default(0),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const shoppingItems = sqliteTable("shopping_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  listId: integer("list_id")
    .notNull()
    .references(() => shoppingLists.id),
  name: text("name").notNull(),
  quantity: text("quantity"),
  checked: integer("checked", { mode: "boolean" }).default(false),
  sortOrder: integer("sort_order").default(0),
  addedBy: integer("added_by").references(() => users.id),
  // The ID that the app gave the item. It stops a second copy.
  clientId: text("client_id"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const itemHistory = sqliteTable("item_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  useCount: integer("use_count").default(1),
  lastUsed: text("last_used").default(sql`CURRENT_TIMESTAMP`),
});

export const MEAL_SLOTS = ["side", "main", "dessert"] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

export const recipes = sqliteTable("recipes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  instructions: text("instructions"),
  prepTime: integer("prep_time"),
  cookTime: integer("cook_time"),
  servings: integer("servings"),
  category: text("category").default("main"),
  imageUrl: text("image_url"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const recipeIngredients = sqliteTable("recipe_ingredients", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  recipeId: integer("recipe_id")
    .notNull()
    .references(() => recipes.id),
  name: text("name").notNull(),
  quantity: text("quantity"),
  amount: real("amount"),
  unit: text("unit"),
  section: text("section"),
  sortOrder: integer("sort_order").default(0),
});

// A prep step of a recipe, for example "Take the beef out of the freezer".
// When the recipe is on the meal plan, the app reminds the household
// days_before days before the meal, at time (HH:MM, the time of the device).
export const recipeReminders = sqliteTable("recipe_reminders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  recipeId: integer("recipe_id")
    .notNull()
    .references(() => recipes.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  daysBefore: integer("days_before").notNull().default(1),
  time: text("time").notNull().default("18:00"),
  sortOrder: integer("sort_order").default(0),
});

export type RecipeReminder = typeof recipeReminders.$inferSelect;

export const mealPlan = sqliteTable("meal_plan", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  slot: text("slot").notNull().default("main"),
  recipeId: integer("recipe_id").references(() => recipes.id),
  servingsMultiplier: real("servings_multiplier").default(1),
  customMeal: text("custom_meal"),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const activities = sqliteTable("activities", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  category: text("category").notNull(), // location, activity, restaurant, dish, film
  imageUrl: text("image_url"),
  notes: text("notes"),
  status: text("status").notNull().default("wishlist"), // wishlist, planned, completed
  completedDate: text("completed_date"),
  rating: integer("rating"), // 1-5
  url: text("url"),
  location: text("location"),
  estimatedCost: text("estimated_cost"), // low, medium, high, splurge
  duration: text("duration"), // quick, half-day, full-day, weekend, week+
  season: text("season"), // any, spring, summer, fall, winter
  priority: text("priority").default("medium"), // low, medium, high
  tags: text("tags"), // JSON array as string
  review: text("review"),
  media: text("media"), // the facts of a film or show as JSON (src/lib/media.ts)
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const appliances = sqliteTable("appliances", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  location: text("location"),
  brand: text("brand"),
  model: text("model"),
  purchaseDate: text("purchase_date"),
  warrantyExpiry: text("warranty_expiry"),
  manualUrl: text("manual_url"),
  warrantyDocUrl: text("warranty_doc_url"),
  householdId: integer("household_id").references(() => households.id),
  notes: text("notes"),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
  featureKey: text("feature_key"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const vendors = sqliteTable("vendors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category"), // Plumber, Electrician, HVAC, Appliance Repair, Landscaping, Cleaning, General, Other
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  notes: text("notes"),
  rating: integer("rating"), // 1-5
  householdId: integer("household_id").references(() => households.id),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Household = typeof households.$inferSelect;
export type NewHousehold = typeof households.$inferInsert;
export type UserHousehold = typeof userHouseholds.$inferSelect;
export type NewUserHousehold = typeof userHouseholds.$inferInsert;
export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type Completion = typeof completions.$inferSelect;
export type NewCompletion = typeof completions.$inferInsert;
export type GoogleCalendarSettings = typeof googleCalendarSettings.$inferSelect;
export type NewGoogleCalendarSettings = typeof googleCalendarSettings.$inferInsert;
export type TaskCalendarEvent = typeof taskCalendarEvents.$inferSelect;
export type NewTaskCalendarEvent = typeof taskCalendarEvents.$inferInsert;
export type ShoppingList = typeof shoppingLists.$inferSelect;
export type NewShoppingList = typeof shoppingLists.$inferInsert;
export type ShoppingItem = typeof shoppingItems.$inferSelect;
export type NewShoppingItem = typeof shoppingItems.$inferInsert;
export type ItemHistory = typeof itemHistory.$inferSelect;
export type NewItemHistory = typeof itemHistory.$inferInsert;
export type Recipe = typeof recipes.$inferSelect;
export type NewRecipe = typeof recipes.$inferInsert;
export type RecipeIngredient = typeof recipeIngredients.$inferSelect;
export type NewRecipeIngredient = typeof recipeIngredients.$inferInsert;
export type MealPlan = typeof mealPlan.$inferSelect;
export type NewMealPlan = typeof mealPlan.$inferInsert;
/** A file that belongs to a record. The data is in the uploads folder. See src/lib/files.ts. */
export const files = sqliteTable("files", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerType: text("owner_type").notNull(), // appliance
  ownerId: integer("owner_id").notNull(),
  kind: text("kind").notNull().default("other"), // manual, warranty, receipt, other
  name: text("name").notNull(),
  key: text("key").notNull().unique(), // the path in the uploads folder
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export type StoredFile = typeof files.$inferSelect;

// The address book. phones and emails are JSON text: [{ label, value }]. See src/lib/contacts.ts.
export const contacts = sqliteTable("contacts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id").notNull().references(() => households.id, { onDelete: "cascade" }),
  firstName: text("first_name"),
  lastName: text("last_name"),
  organisation: text("organisation"),
  group: text("group_name"),
  phones: text("phones").notNull().default("[]"),
  emails: text("emails").notNull().default("[]"),
  street: text("street"),
  suburb: text("suburb"),
  state: text("state"),
  postcode: text("postcode"),
  country: text("country"),
  birthday: text("birthday"), // yyyy-MM-dd, or --MM-dd with no year
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type ContactRow = typeof contacts.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type NewActivity = typeof activities.$inferInsert;
export type Appliance = typeof appliances.$inferSelect;
export type NewAppliance = typeof appliances.$inferInsert;
export const quotes = sqliteTable("quotes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  vendorId: integer("vendor_id").references(() => vendors.id),
  description: text("description").notNull(),
  total: real("total").notNull(),
  labour: real("labor"),
  materials: real("materials"),
  other: real("other"),
  status: text("status").notNull().default("pending"), // pending, accepted, rejected
  receivedDate: text("received_date"),
  householdId: integer("household_id").references(() => households.id),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const vehicles = sqliteTable("vehicles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  make: text("make"),
  model: text("model"),
  year: integer("year"),
  colour: text("colour"),
  regoNumber: text("rego_number"),
  regoState: text("rego_state"),
  vin: text("vin"),
  purchaseDate: text("purchase_date"),
  purchasePrice: real("purchase_price"),
  currentOdometer: integer("current_odometer"),
  imageUrl: text("image_url"),
  regoExpiry: text("rego_expiry"),
  insuranceProvider: text("insurance_provider"),
  insuranceExpiry: text("insurance_expiry"),
  warrantyExpiryDate: text("warranty_expiry_date"),
  warrantyExpiryKm: integer("warranty_expiry_km"),
  notes: text("notes"),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
  featureKey: text("feature_key"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const vehicleServices = sqliteTable("vehicle_services", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehicles.id),
  date: text("date").notNull(),
  odometer: integer("odometer"),
  vendorId: integer("vendor_id").references(() => vendors.id),
  cost: real("cost"),
  description: text("description").notNull(),
  serviceType: text("service_type"),
  receiptUrl: text("receipt_url"),
  isDiy: integer("is_diy").default(0),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const fuelLogs = sqliteTable("fuel_logs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  vehicleId: integer("vehicle_id")
    .notNull()
    .references(() => vehicles.id),
  date: text("date").notNull(),
  odometer: integer("odometer").notNull(),
  litres: real("litres").notNull(),
  costTotal: real("cost_total").notNull(),
  costPerLitre: real("cost_per_litre"),
  station: text("station"),
  isFullTank: integer("is_full_tank").default(1),
  notes: text("notes"),
  /** The upload keys of the photos of the dash and the pump. */
  photos: text("photos", { mode: "json" }).$type<string[]>(),
  /** The ID that the app gave to the fill. It stops a second copy. */
  clientId: text("client_id"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Vendor = typeof vendors.$inferSelect;
export type NewVendor = typeof vendors.$inferInsert;
export type Quote = typeof quotes.$inferSelect;
export type NewQuote = typeof quotes.$inferInsert;
export type Vehicle = typeof vehicles.$inferSelect;
export type NewVehicle = typeof vehicles.$inferInsert;
export type VehicleService = typeof vehicleServices.$inferSelect;
export type NewVehicleService = typeof vehicleServices.$inferInsert;
export const personalAccessTokens = sqliteTable("personal_access_tokens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  scopes: text("scopes").notNull(), // JSON string array
  lastUsedAt: text("last_used_at"),
  expiresAt: text("expires_at"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const pairingCodes = sqliteTable("pairing_codes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  codeHash: text("code_hash").notNull().unique(),
  expiresAt: text("expires_at").notNull(),
  usedAt: text("used_at"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

// A project, for example "Move the shed and lay a patio". Claude pushes the
// plan (src/lib/projects.ts). The household ticks it off in the app.
// `edited` holds the names of the fields that the household changed: a new
// push does not overwrite them.
export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  summary: text("summary"),
  status: text("status").notNull().default("planning"),
  budget: real("budget"),
  targetDate: text("target_date"),
  startDate: text("start_date"), // not before this date
  durationDays: integer("duration_days"), // calendar days; null: from the steps
  notes: text("notes"),
  edited: text("edited").notNull().default("[]"),
  version: integer("version").notNull().default(0),
  proposal: text("proposal"), // JSON: { siteId, add, remove }
  proposalAppliedAt: text("proposal_applied_at"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

// A project that must be done before another one can start.
export const projectDependencies = sqliteTable(
  "project_dependencies",
  {
    projectId: integer("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    dependsOnId: integer("depends_on_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.dependsOnId] })]
);

// The materials, the equipment, the steps and the open questions of a
// project, in one table. `key` matches an item to the same item in the next
// push. `origin` is 'claude' (from a push) or 'user' (added in the app).
export const projectItems = sqliteTable("project_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(), // material, equipment, step, question
  key: text("key"),
  origin: text("origin").notNull().default("claude"),
  section: text("section"),
  name: text("name").notNull(),
  body: text("body"),
  quantity: real("quantity"),
  unit: text("unit"),
  unitPrice: real("unit_price"),
  supplier: text("supplier"),
  url: text("url"),
  priceDate: text("price_date"),
  source: text("source"), // equipment: owned, buy, hire, borrow
  diagramKey: text("diagram_key"),
  duration: text("duration"),
  vendorId: integer("vendor_id").references(() => vendors.id, { onDelete: "set null" }),
  edited: text("edited").notNull().default("[]"),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  doneAt: text("done_at"),
  doneBy: integer("done_by").references(() => users.id, { onDelete: "set null" }),
  droppedAt: text("dropped_at"),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const projectDiagrams = sqliteTable("project_diagrams", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  title: text("title").notNull(),
  kind: text("kind").notNull(), // svg, chart
  source: text("source").notNull(),
  caption: text("caption"),
  sortOrder: integer("sort_order").notNull().default(0),
});

// Each push, as Claude sent it.
export const projectVersions = sqliteTable("project_versions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  version: integer("version").notNull(),
  note: text("note"),
  payload: text("payload").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

// The site plan of a household: the land and the house as shapes in
// millimetres (src/lib/site). Claude draws it with the MCP tools.
export const sites = sqliteTable("sites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  propertyId: integer("property_id").references(() => properties.id, { onDelete: "set null" }),
  name: text("name").notNull(),
  northDeg: real("north_deg"),
  backdrop: text("backdrop"), // JSON: the photo under the drawing
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const siteFeatures = sqliteTable("site_features", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  siteId: integer("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  key: text("key").notNull(),
  kind: text("kind").notNull(),
  name: text("name"),
  geometry: text("geometry").notNull(), // JSON
  parent: text("parent"),
  accuracy: text("accuracy").notNull().default("guessed"),
  props: text("props").notNull().default("{}"), // JSON
  notes: text("notes"),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

// A copy of the site before each change, so that a change can be undone.
export const siteHistory = sqliteTable("site_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  siteId: integer("site_id")
    .notNull()
    .references(() => sites.id, { onDelete: "cascade" }),
  reason: text("reason").notNull(),
  snapshot: text("snapshot").notNull(),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

// Things in the house and where they are: "the drill, garage, shelf 2".
export const inventoryItems = sqliteTable("inventory_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id")
    .notNull()
    .references(() => households.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: text("category"),
  quantity: real("quantity"),
  unit: text("unit"),
  siteId: integer("site_id").references(() => sites.id, { onDelete: "set null" }),
  featureKey: text("feature_key"),
  spot: text("spot"),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Site = typeof sites.$inferSelect;
export type SiteFeatureRow = typeof siteFeatures.$inferSelect;
export type InventoryItem = typeof inventoryItems.$inferSelect;

export type Project = typeof projects.$inferSelect;
export type ProjectItem = typeof projectItems.$inferSelect;
export type ProjectDiagram = typeof projectDiagrams.$inferSelect;

export type FuelLog = typeof fuelLogs.$inferSelect;
export type NewFuelLog = typeof fuelLogs.$inferInsert;
export type PersonalAccessToken = typeof personalAccessTokens.$inferSelect;
export type NewPersonalAccessToken = typeof personalAccessTokens.$inferInsert;
export type PairingCode = typeof pairingCodes.$inferSelect;

export const properties = sqliteTable("properties", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  address: text("address").notNull(),
  purchasePrice: real("purchase_price").notNull(),
  purchaseDate: text("purchase_date").notNull(),
  loanAmountOriginal: real("loan_amount_original").notNull(),
  loanTermYears: integer("loan_term_years"),
  lender: text("lender"),
  notes: text("notes"),
  householdId: integer("household_id").references(() => households.id),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export const mortgageRates = sqliteTable("mortgage_rates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  propertyId: integer("property_id").notNull().references(() => properties.id),
  effectiveDate: text("effective_date").notNull(),
  annualRate: real("annual_rate").notNull(),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const mortgagePayments = sqliteTable("mortgage_payments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  propertyId: integer("property_id").notNull().references(() => properties.id),
  date: text("date").notNull(),
  paymentAmount: real("payment_amount").notNull(),
  interestAmount: real("interest_amount").notNull(),
  principalAmount: real("principal_amount").notNull(),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const propertyValuations = sqliteTable("property_valuations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  propertyId: integer("property_id").notNull().references(() => properties.id),
  date: text("date").notNull(),
  estimatedValue: real("estimated_value").notNull(),
  source: text("source"),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export const householdExpenses = sqliteTable("household_expenses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  category: text("category").notNull(),
  description: text("description").notNull(),
  amount: real("amount").notNull(),
  vendorId: integer("vendor_id").references(() => vendors.id),
  receiptUrl: text("receipt_url"),
  notes: text("notes"),
  householdId: integer("household_id").references(() => households.id),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

// A cost that comes back: insurance, bills, subscriptions and memberships.
export const recurringCosts = sqliteTable("recurring_costs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  householdId: integer("household_id").notNull().references(() => households.id),
  name: text("name").notNull(),
  kind: text("kind").$type<CostKind>().notNull(),
  provider: text("provider"),
  everyCount: integer("every_count").notNull().default(1),
  everyUnit: text("every_unit").$type<PeriodUnit>().notNull(),
  nextDue: text("next_due").notNull(),
  autoRenews: integer("auto_renews", { mode: "boolean" }).notNull().default(true),
  isEstimate: integer("is_estimate", { mode: "boolean" }).notNull().default(false),
  /** Days before the due date. Null is no reminder. */
  remindDays: integer("remind_days"),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  vehicleId: integer("vehicle_id").references(() => vehicles.id, { onDelete: "set null" }),
  propertyId: integer("property_id").references(() => properties.id, { onDelete: "set null" }),
  /** The registration of the vehicle. Its due date is the rego expiry of the vehicle. */
  isRego: integer("is_rego", { mode: "boolean" }).notNull().default(false),
  url: text("url"),
  notes: text("notes"),
  endedOn: text("ended_on"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

// Each price of a recurring cost: a renewal, a bill or a price rise.
export const recurringPrices = sqliteTable("recurring_prices", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  costId: integer("cost_id").notNull().references(() => recurringCosts.id, { onDelete: "cascade" }),
  date: text("date").notNull(),
  amount: real("amount").notNull(),
  provider: text("provider"),
  outcome: text("outcome").$type<Outcome>(),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
});

export type Property = typeof properties.$inferSelect;
export type NewProperty = typeof properties.$inferInsert;
export type MortgageRate = typeof mortgageRates.$inferSelect;
export type NewMortgageRate = typeof mortgageRates.$inferInsert;
export type MortgagePayment = typeof mortgagePayments.$inferSelect;
export type NewMortgagePayment = typeof mortgagePayments.$inferInsert;
export type PropertyValuation = typeof propertyValuations.$inferSelect;
export type NewPropertyValuation = typeof propertyValuations.$inferInsert;
export const propertyIncome = sqliteTable("property_income", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  propertyId: integer("property_id").notNull().references(() => properties.id),
  date: text("date").notNull(),
  amount: real("amount").notNull(),
  category: text("category").notNull(), // rent, bond, other
  description: text("description"),
  tenant: text("tenant"),
  notes: text("notes"),
  createdAt: text("created_at").default(sql`CURRENT_TIMESTAMP`),
  updatedAt: text("updated_at").default(sql`CURRENT_TIMESTAMP`),
});

export type HouseholdExpense = typeof householdExpenses.$inferSelect;
export type NewHouseholdExpense = typeof householdExpenses.$inferInsert;
export type PropertyIncome = typeof propertyIncome.$inferSelect;
export type NewPropertyIncome = typeof propertyIncome.$inferInsert;
