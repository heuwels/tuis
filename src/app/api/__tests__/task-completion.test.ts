import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { format } from "date-fns";
import * as schema from "@/lib/db/schema";
import { DELETE, POST } from "@/app/api/households/[householdId]/tasks/[id]/complete/route";

let testDb: ReturnType<typeof drizzle>;
let sqlite: Database;

vi.mock("@/lib/db", () => ({
  get db() {
    return testDb;
  },
  schema,
}));
vi.mock("@/lib/calendar", () => ({ syncTask: vi.fn(async () => {}) }));

const today = format(new Date(), "yyyy-MM-dd");

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  sqlite.exec(`
    CREATE TABLE tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, area TEXT NOT NULL, frequency TEXT NOT NULL,
      assigned_day TEXT, season TEXT, notes TEXT, extended_notes TEXT, assigned_to INTEGER, appliance_id INTEGER,
      household_id INTEGER, last_completed TEXT, next_due TEXT, created_at TEXT, updated_at TEXT
    );
    CREATE TABLE completions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL REFERENCES tasks(id), completed_at TEXT NOT NULL,
      completed_by INTEGER, vendor_id INTEGER, cost TEXT, cost_amount REAL, previous TEXT
    );
    INSERT INTO tasks (name, area, frequency, household_id, last_completed, next_due)
    VALUES ('Clean the fridge', 'Kitchen', 'Monthly', 1, '2026-04-22', '2026-06-02');
  `);
  testDb = drizzle(sqlite, { schema });
});
afterEach(() => sqlite.close());

const call = (handler: typeof POST, body?: object, householdId = "1") =>
  handler(new Request("http://localhost/", { method: body ? "POST" : "DELETE", body: body && JSON.stringify(body) }), {
    params: Promise.resolve({ householdId, id: "1" }),
  });
const done = (body: object = {}) => call(POST, body);
const undo = (householdId?: string) => call(DELETE, undefined, householdId);
const dates = () => sqlite.prepare("SELECT last_completed AS last, next_due AS next FROM tasks").get();
const rows = () => (sqlite.prepare("SELECT COUNT(*) AS n FROM completions").get() as { n: number }).n;

describe("undo a completion", () => {
  it("puts the exact dates back, also after a snooze", async () => {
    await done();
    expect(dates()).toMatchObject({ last: today });
    const res = await undo();
    expect(await res.json()).toEqual({ success: true, lastCompleted: "2026-04-22", nextDue: "2026-06-02", undone: 1 });
    expect(dates()).toEqual({ last: "2026-04-22", next: "2026-06-02" });
    expect(rows()).toBe(0);
  });

  it("takes back the repeats of one tap together", async () => {
    for (let i = 0; i < 5; i++) await done({ completedBy: 3 });
    expect((await (await undo()).json()).undone).toBe(5);
    expect(dates()).toEqual({ last: "2026-04-22", next: "2026-06-02" });
  });

  it("keeps a completion with other details", async () => {
    await done({ completedBy: 3, cost: "180" });
    await done({ completedBy: 3 });
    expect((await (await undo()).json()).undone).toBe(1);
    expect(sqlite.prepare("SELECT cost FROM completions").all()).toEqual([{ cost: "180" }]);
    expect(dates()).toMatchObject({ last: today });
  });

  it("works out the dates for completions from before this version", async () => {
    sqlite.exec(`INSERT INTO completions (task_id, completed_at) VALUES (1, '2026-01-26'), (1, '2026-04-22'), (1, '${today}'), (1, '${today}')`);
    expect(await (await undo()).json()).toMatchObject({ lastCompleted: "2026-04-22", nextDue: "2026-05-22", undone: 2 });
    expect(rows()).toBe(2);
  });

  it("makes a chore due today when no completion is left and the old dates are not known", async () => {
    sqlite.exec(`INSERT INTO completions (task_id, completed_at) VALUES (1, '${today}')`);
    expect(await (await undo()).json()).toMatchObject({ lastCompleted: null, nextDue: today });
  });

  it("refuses a chore that is not done, or that is in another household", async () => {
    expect((await undo()).status).toBe(409);
    await done();
    expect((await undo("2")).status).toBe(404);
    expect(rows()).toBe(1);
  });
});
