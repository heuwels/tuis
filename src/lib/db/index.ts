import { Database, type Changes } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "./schema";
import path from "path";
import { dataDir } from "@/lib/data-dir";
import fs from "fs";
import { parseQuantityString } from "../ingredients";

// Use /app/data in Docker, otherwise current directory
export function getDbPath() {
  return path.join(dataDir(), "chore-calendar.db");
}

// Lazy initialization - only connect when needed (not at build time)
/**
 * The database. Drizzle types .run() on bun:sqlite as void, but it returns
 * the Changes of bun:sqlite ({ changes, lastInsertRowid }), as better-sqlite3
 * did. The handlers use both values, so the type says so.
 */
export type Db = BaseSQLiteDatabase<"sync", Changes, typeof schema>;

let _db: Db | null = null;

function initDb(): Db {
  if (_db) return _db;

  const dbPath = getDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new Database(dbPath, { create: true });
  configureConnection(sqlite);

  // Initialize tables
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS households (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS user_households (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      household_id INTEGER NOT NULL REFERENCES households(id),
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      area TEXT NOT NULL,
      frequency TEXT NOT NULL,
      assigned_day TEXT,
      season TEXT,
      notes TEXT,
      assigned_to INTEGER REFERENCES users(id),
      last_completed TEXT,
      next_due TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL,
      completed_at TEXT NOT NULL,
      completed_by INTEGER REFERENCES users(id),
      FOREIGN KEY (task_id) REFERENCES tasks(id)
    );

    CREATE TABLE IF NOT EXISTS google_calendar_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      access_token TEXT NOT NULL,
      refresh_token TEXT NOT NULL,
      token_expiry TEXT NOT NULL,
      calendar_id TEXT DEFAULT 'primary',
      connected_email TEXT NOT NULL,
      sync_enabled INTEGER DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS task_calendar_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL,
      google_event_id TEXT NOT NULL,
      event_date TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS shopping_lists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT DEFAULT '#3b82f6',
      sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS shopping_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      list_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT,
      checked INTEGER DEFAULT 0,
      sort_order INTEGER DEFAULT 0,
      added_by INTEGER REFERENCES users(id),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (list_id) REFERENCES shopping_lists(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS item_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      use_count INTEGER DEFAULT 1,
      last_used TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      instructions TEXT,
      prep_time INTEGER,
      cook_time INTEGER,
      servings INTEGER,
      image_url TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS recipe_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      quantity TEXT,
      sort_order INTEGER DEFAULT 0,
      FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recipe_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL,
      text TEXT NOT NULL,
      days_before INTEGER NOT NULL DEFAULT 1,
      time TEXT NOT NULL DEFAULT '18:00',
      sort_order INTEGER DEFAULT 0,
      FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS meal_plan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      slot TEXT NOT NULL DEFAULT 'main',
      recipe_id INTEGER REFERENCES recipes(id),
      custom_meal TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(date, slot)
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      image_url TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'wishlist',
      completed_date TEXT,
      rating INTEGER,
      url TEXT,
      location TEXT,
      estimated_cost TEXT,
      duration TEXT,
      season TEXT,
      priority TEXT DEFAULT 'medium',
      tags TEXT,
      review TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS appliances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location TEXT,
      brand TEXT,
      model TEXT,
      purchase_date TEXT,
      warranty_expiry TEXT,
      manual_url TEXT,
      warranty_doc_url TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vendors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT,
      phone TEXT,
      email TEXT,
      website TEXT,
      notes TEXT,
      rating INTEGER,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vendor_id INTEGER REFERENCES vendors(id),
      description TEXT NOT NULL,
      total REAL NOT NULL,
      labor REAL,
      materials REAL,
      other REAL,
      status TEXT NOT NULL DEFAULT 'pending',
      received_date TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      make TEXT,
      model TEXT,
      year INTEGER,
      colour TEXT,
      rego_number TEXT,
      rego_state TEXT,
      vin TEXT,
      purchase_date TEXT,
      purchase_price REAL,
      current_odometer INTEGER,
      image_url TEXT,
      rego_expiry TEXT,
      insurance_provider TEXT,
      insurance_expiry TEXT,
      warranty_expiry_date TEXT,
      warranty_expiry_km INTEGER,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vehicle_services (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      odometer INTEGER,
      vendor_id INTEGER REFERENCES vendors(id),
      cost REAL,
      description TEXT NOT NULL,
      service_type TEXT,
      receipt_url TEXT,
      is_diy INTEGER DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS fuel_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      odometer INTEGER NOT NULL,
      litres REAL NOT NULL,
      cost_total REAL NOT NULL,
      cost_per_litre REAL,
      station TEXT,
      is_full_tank INTEGER DEFAULT 1,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS personal_access_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      scopes TEXT NOT NULL,
      last_used_at TEXT,
      expires_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'planning',
      budget REAL,
      target_date TEXT,
      notes TEXT,
      edited TEXT NOT NULL DEFAULT '[]',
      version INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS project_dependencies (
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      depends_on_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      PRIMARY KEY (project_id, depends_on_id)
    );

    CREATE TABLE IF NOT EXISTS project_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      key TEXT,
      origin TEXT NOT NULL DEFAULT 'claude',
      section TEXT,
      name TEXT NOT NULL,
      body TEXT,
      quantity REAL,
      unit TEXT,
      unit_price REAL,
      supplier TEXT,
      url TEXT,
      price_date TEXT,
      source TEXT,
      diagram_key TEXT,
      duration TEXT,
      vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
      edited TEXT NOT NULL DEFAULT '[]',
      done INTEGER NOT NULL DEFAULT 0,
      done_at TEXT,
      done_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      dropped_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS project_items_project ON project_items(project_id, kind);

    CREATE TABLE IF NOT EXISTS project_diagrams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      source TEXT NOT NULL,
      caption TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS project_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      version INTEGER NOT NULL,
      note TEXT,
      payload TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
      name TEXT NOT NULL,
      north_deg REAL,
      backdrop TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS site_features (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      key TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT,
      geometry TEXT NOT NULL,
      parent TEXT,
      accuracy TEXT NOT NULL DEFAULT 'guessed',
      props TEXT NOT NULL DEFAULT '{}',
      notes TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(site_id, key)
    );

    CREATE TABLE IF NOT EXISTS site_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
      reason TEXT NOT NULL,
      snapshot TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      category TEXT,
      quantity REAL,
      unit TEXT,
      site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL,
      feature_key TEXT,
      spot TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pairing_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS properties (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      address TEXT NOT NULL,
      purchase_price REAL NOT NULL,
      purchase_date TEXT NOT NULL,
      loan_amount_original REAL NOT NULL,
      loan_term_years INTEGER,
      lender TEXT,
      notes TEXT,
      household_id INTEGER REFERENCES households(id),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS mortgage_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      effective_date TEXT NOT NULL,
      annual_rate REAL NOT NULL,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS mortgage_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      payment_amount REAL NOT NULL,
      interest_amount REAL NOT NULL,
      principal_amount REAL NOT NULL,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_valuations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      estimated_value REAL NOT NULL,
      source TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS household_expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      vendor_id INTEGER REFERENCES vendors(id),
      receipt_url TEXT,
      notes TEXT,
      household_id INTEGER REFERENCES households(id),
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS recurring_costs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id),
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      provider TEXT,
      every_count INTEGER NOT NULL DEFAULT 1,
      every_unit TEXT NOT NULL,
      next_due TEXT NOT NULL,
      auto_renews INTEGER NOT NULL DEFAULT 1,
      is_estimate INTEGER NOT NULL DEFAULT 0,
      remind_days INTEGER,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      vehicle_id INTEGER REFERENCES vehicles(id) ON DELETE SET NULL,
      property_id INTEGER REFERENCES properties(id) ON DELETE SET NULL,
      is_rego INTEGER NOT NULL DEFAULT 0,
      url TEXT,
      notes TEXT,
      ended_on TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS recurring_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cost_id INTEGER NOT NULL REFERENCES recurring_costs(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      amount REAL NOT NULL,
      provider TEXT,
      outcome TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS property_income (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      property_id INTEGER NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      description TEXT,
      tenant TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Add new columns if they don't exist (migrations for existing databases)
  try {
    sqlite.exec(`ALTER TABLE tasks ADD COLUMN assigned_to INTEGER REFERENCES users(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE completions ADD COLUMN completed_by INTEGER REFERENCES users(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE tasks ADD COLUMN appliance_id INTEGER REFERENCES appliances(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE completions ADD COLUMN vendor_id INTEGER REFERENCES vendors(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE completions ADD COLUMN cost TEXT`);
  } catch { /* column already exists */ }

  // Task extended notes
  try {
    sqlite.exec(`ALTER TABLE tasks ADD COLUMN extended_notes TEXT`);
  } catch { /* column already exists */ }

  // Meal plan servings multiplier
  try {
    sqlite.exec(`ALTER TABLE meal_plan ADD COLUMN servings_multiplier REAL DEFAULT 1`);
  } catch { /* column already exists */ }

  // Recipe category (side/main/dessert)
  try {
    sqlite.exec(`ALTER TABLE recipes ADD COLUMN category TEXT DEFAULT 'main'`);
  } catch { /* column already exists */ }

  // Meal plan slot column + unique constraint migration
  migrateMealPlanSlots(sqlite);

  // Recipe ingredient structured fields
  try {
    sqlite.exec(`ALTER TABLE recipe_ingredients ADD COLUMN amount REAL`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE recipe_ingredients ADD COLUMN unit TEXT`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE recipe_ingredients ADD COLUMN section TEXT`);
  } catch { /* column already exists */ }

  // Migrate legacy quantity strings to structured amount+unit
  migrateLegacyQuantities(sqlite);

  // Structured cost field for completions (legacy cost is TEXT)
  try {
    sqlite.exec(`ALTER TABLE completions ADD COLUMN cost_amount REAL`);
  } catch { /* column already exists */ }

  // The dates of the chore before a completion, to undo it
  try {
    sqlite.exec(`ALTER TABLE completions ADD COLUMN previous TEXT`);
  } catch { /* column already exists */ }

  // Backfill cost_amount from legacy TEXT cost field
  migrateCompletionCosts(sqlite);

  // Finance multi-household support: add household_id columns to top-level
  // finance tables. Children (mortgage_*, property_valuations, property_income)
  // inherit scope via property_id FK.
  try {
    sqlite.exec(`ALTER TABLE properties ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch {
    // Column already exists
  }
  try {
    sqlite.exec(`ALTER TABLE household_expenses ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch {
    // Column already exists
  }

  // Multi-household support: add household_id columns
  try {
    sqlite.exec(`ALTER TABLE tasks ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE appliances ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE vendors ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch { /* column already exists */ }

  try {
    sqlite.exec(`ALTER TABLE quotes ADD COLUMN household_id INTEGER REFERENCES households(id)`);
  } catch { /* column already exists */ }

  // Backfill: create default household and assign existing data
  migrateToHouseholds(sqlite);

  // Where a thing is on the site plan: a site and the key of a feature.
  for (const table of ["appliances", "vehicles"]) {
    try {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN site_id INTEGER REFERENCES sites(id) ON DELETE SET NULL`);
    } catch { /* column already exists */ }
    try {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN feature_key TEXT`);
    } catch { /* column already exists */ }
  }

  // The changes that a project makes to the site plan.
  try {
    sqlite.exec(`ALTER TABLE projects ADD COLUMN proposal TEXT`);
  } catch { /* column already exists */ }
  try {
    sqlite.exec(`ALTER TABLE projects ADD COLUMN proposal_applied_at TEXT`);
  } catch { /* column already exists */ }

  // The place of a project on the timeline.
  for (const column of ["start_date TEXT", "duration_days INTEGER"]) {
    try {
      sqlite.exec(`ALTER TABLE projects ADD COLUMN ${column}`);
    } catch { /* column already exists */ }
  }

  // The photos of a fill, and the ID that stops a second copy of it.
  for (const column of ["photos TEXT", "client_id TEXT"]) {
    try {
      sqlite.exec(`ALTER TABLE fuel_logs ADD COLUMN ${column}`);
    } catch { /* column already exists */ }
  }
  sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS fuel_logs_client_id ON fuel_logs(client_id)`);

  // The ID that stops a second copy of a shopping item.
  try {
    sqlite.exec(`ALTER TABLE shopping_items ADD COLUMN client_id TEXT`);
  } catch { /* column already exists */ }
  sqlite.exec(`CREATE UNIQUE INDEX IF NOT EXISTS shopping_items_client_id ON shopping_items(client_id)`);

  // The facts of a film or show, as JSON (src/lib/media.ts).
  try {
    sqlite.exec(`ALTER TABLE activities ADD COLUMN media TEXT`);
  } catch { /* column already exists */ }

  // The files that belong to a record, for example the manual of an appliance.
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS files (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_type TEXT NOT NULL,
      owner_id INTEGER NOT NULL,
      kind TEXT NOT NULL DEFAULT 'other',
      name TEXT NOT NULL,
      key TEXT NOT NULL UNIQUE,
      content_type TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS files_owner ON files(owner_type, owner_id);
  `);

  // The address book. The phones and the emails are JSON: [{ label, value }].
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      first_name TEXT,
      last_name TEXT,
      organisation TEXT,
      group_name TEXT,
      phones TEXT NOT NULL DEFAULT '[]',
      emails TEXT NOT NULL DEFAULT '[]',
      street TEXT,
      suburb TEXT,
      state TEXT,
      postcode TEXT,
      country TEXT,
      birthday TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS contacts_household ON contacts(household_id);
  `);

  // A paired device has full access. Give the device tokens the scopes of
  // the areas that came after the pairing. Safe to run again.
  grantDeviceScopes(sqlite, ["projects:read", "projects:write", "sites:read", "sites:write", "inventory:read", "inventory:write", "contacts:read", "contacts:write"]);

  clearFalseTimestamps(sqlite);

  _db = drizzle(sqlite, { schema }) as unknown as Db;
  return _db;
}

// Export a getter that lazily initializes
export const db = new Proxy({} as Db, {
  get(_, prop) {
    const realDb = initDb();
    return (realDb as unknown as Record<string | symbol, unknown>)[prop];
  },
});

function migrateMealPlanSlots(sqlite: Database) {
  // Check if the slot column already exists
  const columns = sqlite
    .prepare(`PRAGMA table_info(meal_plan)`)
    .all() as { name: string }[];
  if (columns.some((c) => c.name === "slot")) return;

  // Table-swap migration: add slot column, change unique from (date) to (date, slot)
  sqlite.exec(`
    CREATE TABLE meal_plan_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT NOT NULL,
      slot TEXT NOT NULL DEFAULT 'main',
      recipe_id INTEGER REFERENCES recipes(id),
      servings_multiplier REAL DEFAULT 1,
      custom_meal TEXT,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(date, slot)
    );
    INSERT INTO meal_plan_new (id, date, slot, recipe_id, servings_multiplier, custom_meal, notes, created_at)
      SELECT id, date, 'main', recipe_id, servings_multiplier, custom_meal, notes, created_at FROM meal_plan;
    DROP TABLE meal_plan;
    ALTER TABLE meal_plan_new RENAME TO meal_plan;
  `);
}

function migrateLegacyQuantities(sqlite: Database) {
  // Only migrate rows that have quantity but no amount
  const rows = sqlite
    .prepare(
      `SELECT id, quantity FROM recipe_ingredients WHERE quantity IS NOT NULL AND amount IS NULL`
    )
    .all() as { id: number; quantity: string }[];

  if (rows.length === 0) return;

  const update = sqlite.prepare(
    `UPDATE recipe_ingredients SET amount = ?, unit = ? WHERE id = ?`
  );

  const tx = sqlite.transaction(() => {
    for (const row of rows) {
      const parsed = parseQuantityString(row.quantity);
      if (parsed) {
        update.run(parsed.amount, parsed.unit, row.id);
      }
    }
  });

  tx();
}

function migrateCompletionCosts(sqlite: Database) {
  const rows = sqlite
    .prepare(
      `SELECT id, cost FROM completions WHERE cost IS NOT NULL AND cost_amount IS NULL`
    )
    .all() as { id: number; cost: string }[];

  if (rows.length === 0) return;

  const update = sqlite.prepare(
    `UPDATE completions SET cost_amount = ? WHERE id = ?`
  );

  const tx = sqlite.transaction(() => {
    for (const row of rows) {
      const parsed = parseFloat(row.cost.replace(/[^0-9.-]/g, ""));
      if (!isNaN(parsed)) {
        update.run(parsed, row.id);
      }
    }
  });

  tx();
}

function migrateToHouseholds(sqlite: Database) {
  const householdCount = sqlite
    .prepare(`SELECT COUNT(*) as count FROM households`)
    .get() as { count: number };

  // If no households exist, try to create a default one
  if (householdCount.count === 0) {
    const userCount = sqlite
      .prepare(`SELECT COUNT(*) as count FROM users`)
      .get() as { count: number };

    // No users yet (fresh install) - skip migration, setup wizard will handle it
    if (userCount.count === 0) return;

    const tx = sqlite.transaction(() => {
      // Create default household
      sqlite.exec(`INSERT INTO households (name) VALUES ('Home')`);
      const household = sqlite
        .prepare(`SELECT id FROM households ORDER BY id DESC LIMIT 1`)
        .get() as { id: number };

      // Assign all existing users to the default household
      const users = sqlite.prepare(`SELECT id FROM users`).all() as { id: number }[];
      const insertMembership = sqlite.prepare(
        `INSERT INTO user_households (user_id, household_id, role) VALUES (?, ?, 'owner')`
      );
      for (const user of users) {
        insertMembership.run(user.id, household.id);
      }

      // Backfill household_id on all existing rows
      sqlite.prepare(`UPDATE tasks SET household_id = ? WHERE household_id IS NULL`).run(household.id);
      sqlite.prepare(`UPDATE appliances SET household_id = ? WHERE household_id IS NULL`).run(household.id);
      sqlite.prepare(`UPDATE vendors SET household_id = ? WHERE household_id IS NULL`).run(household.id);
      sqlite.prepare(`UPDATE quotes SET household_id = ? WHERE household_id IS NULL`).run(household.id);
      sqlite.prepare(`UPDATE properties SET household_id = ? WHERE household_id IS NULL`).run(household.id);
      sqlite.prepare(`UPDATE household_expenses SET household_id = ? WHERE household_id IS NULL`).run(household.id);
    });

    tx();
    return;
  }

  // Households exist — backfill any orphaned NULL rows to the first household
  const unassigned = sqlite
    .prepare(
      `SELECT COUNT(*) as count FROM tasks WHERE household_id IS NULL
       UNION ALL SELECT COUNT(*) FROM appliances WHERE household_id IS NULL
       UNION ALL SELECT COUNT(*) FROM vendors WHERE household_id IS NULL
       UNION ALL SELECT COUNT(*) FROM quotes WHERE household_id IS NULL
       UNION ALL SELECT COUNT(*) FROM properties WHERE household_id IS NULL
       UNION ALL SELECT COUNT(*) FROM household_expenses WHERE household_id IS NULL`
    )
    .all() as { count: number }[];

  const totalUnassigned = unassigned.reduce((sum, r) => sum + r.count, 0);
  if (totalUnassigned === 0) return;

  const defaultHousehold = sqlite
    .prepare(`SELECT id FROM households ORDER BY id ASC LIMIT 1`)
    .get() as { id: number };

  sqlite.prepare(`UPDATE tasks SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
  sqlite.prepare(`UPDATE appliances SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
  sqlite.prepare(`UPDATE vendors SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
  sqlite.prepare(`UPDATE quotes SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
  sqlite.prepare(`UPDATE properties SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
  sqlite.prepare(`UPDATE household_expenses SET household_id = ? WHERE household_id IS NULL`).run(defaultHousehold.id);
}

/**
 * The connection settings. The server used better-sqlite3 before Bun, which
 * turns on foreign keys and waits 5 seconds for a lock by default. Keep the
 * same behaviour: the cascades and the integrity checks depend on it.
 */
export function grantDeviceScopes(sqlite: Database, scopes: string[]) {
  const rows = sqlite
    .query(`SELECT id, scopes FROM personal_access_tokens WHERE name LIKE 'Device: %'`)
    .all() as { id: number; scopes: string }[];
  const update = sqlite.query(`UPDATE personal_access_tokens SET scopes = ? WHERE id = ?`);
  for (const row of rows) {
    let current: unknown;
    try {
      current = JSON.parse(row.scopes);
    } catch {
      continue;
    }
    if (!Array.isArray(current)) continue;
    const missing = scopes.filter((s) => !current.includes(s));
    if (missing.length > 0) update.run(JSON.stringify([...current, ...missing]), row.id);
  }
}

/**
 * Older versions saved the text "CURRENT_TIMESTAMP" in place of the time. The
 * true time is not known, so the value becomes NULL. Safe to run again.
 */
export function clearFalseTimestamps(sqlite: Database) {
  const columns = sqlite
    .prepare(
      `SELECT m.name AS tableName, c.name AS columnName
       FROM sqlite_master m JOIN pragma_table_info(m.name) c
       WHERE m.type = 'table' AND c.name IN ('created_at', 'updated_at', 'last_used')`
    )
    .all() as { tableName: string; columnName: string }[];
  sqlite.transaction(() => {
    for (const { tableName, columnName } of columns) {
      sqlite.exec(`UPDATE "${tableName}" SET ${columnName} = NULL WHERE ${columnName} = 'CURRENT_TIMESTAMP'`);
    }
  })();
}

export function configureConnection(sqlite: Database) {
  sqlite.exec("PRAGMA journal_mode = WAL");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec("PRAGMA busy_timeout = 5000");
  // Write each commit to disk before it returns. Slower than NORMAL, but a
  // power cut cannot lose a change that the API reported as saved.
  sqlite.exec("PRAGMA synchronous = FULL");
}

export { schema };
