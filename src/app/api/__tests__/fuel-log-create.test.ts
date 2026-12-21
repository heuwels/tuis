import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "@/lib/db/schema";
import { POST } from "@/app/api/vehicles/[id]/fuel/route";

let testDb: ReturnType<typeof drizzle>;
let sqlite: Database;

vi.mock("@/lib/db", () => ({
  get db() {
    return testDb;
  },
  schema,
}));

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, make TEXT, model TEXT, year INTEGER,
      colour TEXT, rego_number TEXT, rego_state TEXT, vin TEXT, purchase_date TEXT, purchase_price REAL,
      current_odometer INTEGER, image_url TEXT, rego_expiry TEXT, insurance_provider TEXT,
      insurance_expiry TEXT, warranty_expiry_date TEXT, warranty_expiry_km INTEGER, notes TEXT,
      site_id INTEGER, feature_key TEXT, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE fuel_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      date TEXT NOT NULL, odometer INTEGER NOT NULL, litres REAL NOT NULL, cost_total REAL NOT NULL,
      cost_per_litre REAL, station TEXT, is_full_tank INTEGER DEFAULT 1, notes TEXT, photos TEXT, client_id TEXT, created_at TEXT
    );
    INSERT INTO vehicles (name) VALUES ('Car');
  `);
  testDb = drizzle(sqlite, { schema });
});

afterEach(() => sqlite.close());

const post = (costTotal: unknown, more: object = {}) =>
  POST(
    new Request("http://localhost/api/vehicles/1/fuel", {
      method: "POST",
      body: JSON.stringify({ date: "2026-07-12", odometer: 1000, litres: 20, costTotal, ...more }),
    }),
    { params: Promise.resolve({ id: "1" }) }
  );

describe("POST /api/vehicles/:id/fuel", () => {
  it("saves a fill at no cost (#128)", async () => {
    expect((await post(0)).status).toBe(201);
    expect(sqlite.prepare("SELECT cost_total, cost_per_litre FROM fuel_logs").get()).toEqual({
      cost_total: 0,
      cost_per_litre: 0,
    });
  });

  it.each([undefined, null, "", -1, "abc"])("refuses the cost %s", async (cost) => {
    expect((await post(cost)).status).toBe(400);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM fuel_logs").get()).toEqual({ n: 0 });
  });

  it("saves a fill one time when the app sends it again", async () => {
    const first = await post(40, { clientId: "abc" });
    const again = await post(40, { clientId: "abc" });
    expect([first.status, again.status]).toEqual([201, 200]);
    expect((await again.json()).id).toBe((await first.json()).id);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM fuel_logs").get()).toEqual({ n: 1 });
    await post(40);
    await post(40);
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM fuel_logs").get()).toEqual({ n: 3 });
  });

  it("keeps the photos of a fill", async () => {
    expect((await post(40, { photos: ["fuel/1-ab.jpg"] })).status).toBe(201);
    expect(testDb.select().from(schema.fuelLogs).all()[0].photos).toEqual(["fuel/1-ab.jpg"]);
  });

  it.each([["../secret.jpg"], ["https://example.com/a.jpg"], [1], "fuel/1.jpg"])("refuses the photos %s", async (photos) => {
    const value = typeof photos === "string" && photos.startsWith("fuel") ? photos : [photos];
    expect((await post(40, { photos: value })).status).toBe(400);
  });
});
