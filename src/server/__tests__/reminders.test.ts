import fs from "fs";
import os from "os";
import path from "path";
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCalendar, escapeText, foldLine } from "@/lib/ics";
import { addDays, isDate } from "@/lib/reminders";
import { parseReminders } from "@/lib/recipe-reminders";

// The recipe prep steps, the reminders route and the calendar feed, end to
// end through the real server on a temporary data folder.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-reminders-"));

let app: { fetch: (request: Request) => Promise<Response> };

const url = (p: string) => `http://localhost${p}`;
const get = (p: string, headers?: Record<string, string>) => app.fetch(new Request(url(p), { headers }));
const send = (method: string, p: string, body?: unknown, headers?: Record<string, string>) =>
  app.fetch(
    new Request(url(p), {
      method,
      headers: { "content-type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  );
const json = async (res: Response | Promise<Response>) => (await res).json();

let hid: number;
let otherHid: number;
let sam: number;
let alex: number;

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  process.env.TUIS_WEB_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });

  sam = Number((await json(send("POST", "/api/users", { name: "Sam", color: "#3b82f6" }))).id);
  alex = Number((await json(send("POST", "/api/users", { name: "Alex", color: "#ef4444" }))).id);
  hid = Number((await json(send("POST", "/api/households", { name: "Home", userId: sam }))).id);
  otherHid = Number((await json(send("POST", "/api/households", { name: "Beach house", userId: sam }))).id);
});

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.unstubAllEnvs();
});

async function createRecipe(body: Record<string, unknown>) {
  const res = await send("POST", "/api/recipes", body);
  expect(res.status).toBe(201);
  return Number((await res.json()).id);
}

async function token(scopes: string[]) {
  const res = await send("POST", "/api/tokens", { name: `t-${scopes.join("-")}`, scopes });
  expect(res.status).toBe(201);
  return (await res.json()).token as string;
}

describe("recipe prep steps", () => {
  it("saves the steps with a new recipe and returns them in order", async () => {
    const id = await createRecipe({
      name: "Roast beef",
      reminders: [
        { text: "Take the beef out of the freezer", daysBefore: 1, time: "18:00" },
        { text: "  ", daysBefore: 1, time: "09:00" },
        { text: "Rub the beef with salt", daysBefore: 0, time: "15:30" },
      ],
    });
    const recipe = await json(get(`/api/recipes/${id}`));
    expect(recipe.reminders.map((r: { text: string; daysBefore: number; time: string }) => [r.text, r.daysBefore, r.time])).toEqual([
      ["Take the beef out of the freezer", 1, "18:00"],
      ["Rub the beef with salt", 0, "15:30"],
    ]);
  });

  it("keeps the steps when a client sends no reminders, and replaces them when it does", async () => {
    const id = await createRecipe({ name: "Curry", reminders: [{ text: "Soak the lentils", daysBefore: 1, time: "20:00" }] });

    // An older app or the MCP tools: the whole recipe, but no reminders.
    expect((await send("PUT", `/api/recipes/${id}`, { name: "Curry (hot)", ingredients: [] })).status).toBe(200);
    let recipe = await json(get(`/api/recipes/${id}`));
    expect(recipe.name).toBe("Curry (hot)");
    expect(recipe.reminders).toHaveLength(1);

    expect((await send("PUT", `/api/recipes/${id}`, { name: "Curry (hot)", reminders: [{ text: "Buy coriander", daysBefore: 2, time: "08:00" }] })).status).toBe(200);
    recipe = await json(get(`/api/recipes/${id}`));
    expect(recipe.reminders.map((r: { text: string }) => r.text)).toEqual(["Buy coriander"]);

    expect((await send("PUT", `/api/recipes/${id}`, { name: "Curry (hot)", reminders: [] })).status).toBe(200);
    recipe = await json(get(`/api/recipes/${id}`));
    expect(recipe.reminders).toEqual([]);
  });

  it("refuses bad steps before it writes anything", async () => {
    const id = await createRecipe({ name: "Soup", reminders: [{ text: "Make stock", daysBefore: 1, time: "10:00" }] });
    const res = await send("PUT", `/api/recipes/${id}`, { name: "Changed", reminders: [{ text: "x", daysBefore: 1, time: "25:00" }] });
    expect(res.status).toBe(400);
    const recipe = await json(get(`/api/recipes/${id}`));
    expect(recipe.name).toBe("Soup");
    expect(recipe.reminders).toHaveLength(1);

    const before = (await json(get("/api/recipes"))).length;
    expect((await send("POST", "/api/recipes", { name: "Bad", reminders: [{ text: "x", daysBefore: 30 }] })).status).toBe(400);
    expect((await json(get("/api/recipes"))).length).toBe(before);
  });

  it("deletes the steps with the recipe", async () => {
    const id = await createRecipe({ name: "Gone", reminders: [{ text: "Step", daysBefore: 1, time: "10:00" }] });
    expect((await send("DELETE", `/api/recipes/${id}`)).status).toBe(200);
    const sqlite = new Database(path.join(dataDir, "chore-calendar.db"), { readonly: true });
    const row = sqlite.prepare("SELECT COUNT(*) AS n FROM recipe_reminders WHERE recipe_id = ?").get(id) as { n: number };
    sqlite.close();
    expect(row.n).toBe(0);
  });

  it("checks the step fields", () => {
    expect(parseReminders("no")).toEqual({ error: "reminders must be a list" });
    expect(parseReminders([{ text: "A" }])).toEqual({ reminders: [{ text: "A", daysBefore: 1, time: "18:00" }] });
    expect("error" in parseReminders([{ text: "A", daysBefore: 1.5 }])).toBe(true);
    expect("error" in parseReminders([{ text: "A", time: "7:00" }])).toBe(true);
    expect("error" in parseReminders(Array.from({ length: 11 }, () => ({ text: "A" })))).toBe(true);
  });
});

describe("reminders", () => {
  const from = "2030-03-10";

  beforeAll(async () => {
    const beef = await createRecipe({
      name: "Beef stew",
      reminders: [
        { text: "Take the beef out of the freezer", daysBefore: 1, time: "18:00" },
        { text: "Start the slow cooker", daysBefore: 0, time: "08:00" },
      ],
    });
    // In the window, at the start of the window, and too far ahead.
    for (const date of ["2030-03-12", "2030-03-10", "2030-04-30"]) {
      expect((await send("PUT", `/api/meals/${date}`, { recipeId: beef, slot: "main" })).status).toBeLessThan(300);
    }
    // A meal with no recipe makes no reminder.
    await send("PUT", `/api/meals/2030-03-11`, { customMeal: "Takeaway", slot: "main" });

    const chore = (body: Record<string, unknown>, h = hid) => send("POST", `/api/households/${h}/tasks`, { area: "Kitchen", frequency: "Weekly", ...body });
    await chore({ name: "Late chore", nextDue: "2030-03-01", assignedTo: sam });
    await chore({ name: "Chore in window", nextDue: "2030-03-15", assignedTo: alex });
    await chore({ name: "Chore after window", nextDue: "2030-05-01" });
    await chore({ name: "Other household", nextDue: "2030-03-12" }, otherHid);

    await send("POST", "/api/vehicles", { name: "Corolla", regoExpiry: "2030-04-20", insuranceExpiry: "2029-01-01" });
    await send("POST", `/api/households/${hid}/appliances`, { name: "Fridge", warrantyExpiry: "2030-03-20" });
  });

  it("lists the meal prep steps whose time is in the window", async () => {
    const res = await get(`/api/households/${hid}/reminders?from=${from}&days=7`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({ from, to: "2030-03-16" });
    expect(data.mealPrep.map((p: { text: string; at: string; mealDate: string }) => [p.at, p.text, p.mealDate])).toEqual([
      ["2030-03-10T08:00", "Start the slow cooker", "2030-03-10"],
      ["2030-03-11T18:00", "Take the beef out of the freezer", "2030-03-12"],
      ["2030-03-12T08:00", "Start the slow cooker", "2030-03-12"],
    ]);
    expect(data.mealPrep[0].recipeName).toBe("Beef stew");
  });

  it("lists the late chores and the chores in the window, for this household only", async () => {
    const data = await json(get(`/api/households/${hid}/reminders?from=${from}&days=7`));
    expect(data.chores.map((c: { name: string; nextDue: string; assignedTo: number | null }) => [c.name, c.nextDue, c.assignedTo])).toEqual([
      ["Late chore", "2030-03-01", sam],
      ["Chore in window", "2030-03-15", alex],
    ]);
  });

  it("lists the house dates up to 90 days past the window", async () => {
    const data = await json(get(`/api/households/${hid}/reminders?from=${from}&days=7`));
    expect(data.houseDates.map((h: { title: string; date: string; kind: string }) => [h.date, h.kind, h.title])).toEqual([
      ["2030-03-20", "appliance-warranty", "Warranty for Fridge"],
      ["2030-04-20", "rego", "Rego for Corolla"],
    ]);
  });

  it("checks from and days", async () => {
    expect((await get(`/api/households/${hid}/reminders?from=2030-02-30`)).status).toBe(400);
    expect((await get(`/api/households/${hid}/reminders?from=${from}&days=0`)).status).toBe(400);
    expect((await get(`/api/households/${hid}/reminders?from=${from}&days=61`)).status).toBe(400);
  });

  it("leaves out each area that the token cannot read", async () => {
    const t = await token(["tasks:read", "meals:read"]);
    const data = await json(get(`/api/households/${hid}/reminders?from=${from}`, { authorization: `Bearer ${t}` }));
    expect(data.mealPrep).toBeNull(); // needs recipes:read too
    expect(data.houseDates).toBeNull();
    expect(data.chores.length).toBeGreaterThan(0);

    const all = await token(["tasks:read", "meals:read", "recipes:read", "vehicles:read", "appliances:read"]);
    const full = await json(get(`/api/households/${hid}/reminders?from=${from}`, { authorization: `Bearer ${all}` }));
    expect(full.mealPrep.length).toBeGreaterThan(0);
    expect(full.houseDates.length).toBe(2);
  });

  it("refuses a bad token, and a token for a write", async () => {
    expect((await get(`/api/households/${hid}/reminders`, { authorization: "Bearer tuis_nope" })).status).toBe(401);
    const t = await token(["tasks:read"]);
    expect((await send("POST", `/api/households/${hid}/reminders`, {}, { authorization: `Bearer ${t}` })).status).toBe(403);
  });

  it("needs the session when the server has a password", async () => {
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    expect((await get(`/api/households/${hid}/reminders`)).status).toBe(401);
  });
});

describe("calendar feed", () => {
  it("serves an iCalendar file with meals, prep steps, chores and house dates", async () => {
    const res = await get(`/api/households/${hid}/calendar.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/calendar; charset=utf-8");
    const body = await res.text();
    expect(body.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(body).toContain("X-WR-CALNAME:Tuis: Home");
    expect(body).not.toMatch(/[^\r]\n/); // CRLF line ends only
  });

  it("takes the token from ?token= on the feed, and only on the feed", async () => {
    const t = await token(["tasks:read"]);
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    expect((await get(`/api/households/${hid}/calendar.ics`)).status).toBe(401);
    const res = await get(`/api/households/${hid}/calendar.ics?token=${t}`);
    expect(res.status).toBe(200);
    expect((await get(`/api/households/${hid}/calendar.ics?token=tuis_nope`)).status).toBe(401);
    expect((await get(`/api/households/${hid}/reminders?token=${t}`)).status).toBe(401);
    expect((await get(`/api/tasks?token=${t}`)).status).toBe(401);
  });

  it("answers 404 for a household that does not exist", async () => {
    expect((await get(`/api/households/9999/calendar.ics`)).status).toBe(404);
  });

  it("shows the items near today", async () => {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const d0 = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    const d1 = addDays(d0, 1);
    const pie = await createRecipe({ name: "Pie, with chips", reminders: [{ text: "Thaw the pastry", daysBefore: 1, time: "19:00" }] });
    await send("PUT", `/api/meals/${d1}`, { recipeId: pie, slot: "main" });
    await send("POST", `/api/households/${hid}/tasks`, { name: "Bins out", area: "Outside", frequency: "Weekly", nextDue: d0 });

    const body = (await (await get(`/api/households/${hid}/calendar.ics`)).text()).replace(/\r\n /g, "");
    expect(body).toContain(`DTSTART;VALUE=DATE:${d1.replace(/-/g, "")}`);
    expect(body).toContain("SUMMARY:Dinner: Pie\\, with chips");
    expect(body).toContain(`DTSTART:${d0.replace(/-/g, "")}T190000`);
    expect(body).toContain("SUMMARY:Thaw the pastry");
    expect(body).toContain("SUMMARY:Bins out");
    expect(body).toContain("CATEGORIES:Meal prep");
  });
});

describe("iCalendar text", () => {
  it("escapes text values", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });

  it("folds long lines at 75 octets without splitting a character", () => {
    const line = `SUMMARY:${"é".repeat(60)}`;
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
    expect(foldLine("SHORT:1")).toBe("SHORT:1");
  });

  it("writes all-day and timed events", () => {
    const ics = buildCalendar(
      "Test",
      [
        { uid: "a@tuis", summary: "All day", category: "Chores", date: "2030-12-31" },
        { uid: "b@tuis", summary: "Timed", category: "Meal prep", start: "2030-12-31T23:50", minutes: 15 },
      ],
      new Date("2030-01-01T00:00:00Z")
    );
    expect(ics).toContain("DTSTART;VALUE=DATE:20301231\r\nDTEND;VALUE=DATE:20310101");
    expect(ics).toContain("DTSTART:20301231T235000\r\nDTEND:20310101T000500");
    expect(ics).toContain("DTSTAMP:20300101T000000Z");
  });

  it("checks dates", () => {
    expect(isDate("2030-02-28")).toBe(true);
    expect(isDate("2030-02-30")).toBe(false);
    expect(isDate("30-02-2030")).toBe(false);
  });
});
