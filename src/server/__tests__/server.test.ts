import { Database } from "bun:sqlite";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRoutes, matchRoute } from "../router";

// The Bun server end to end: the real route handlers on a temporary data
// folder, through the access gate, plus the web app and the backups.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-server-"));
const webDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-web-"));

let app: { fetch: (request: Request) => Promise<Response> };

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  process.env.TUIS_WEB_DIR = webDir;
  fs.writeFileSync(path.join(webDir, "index.html"), "<html><head></head><body>Tuis app</body></html>");
  fs.mkdirSync(path.join(webDir, "_expo", "static", "js"), { recursive: true });
  fs.writeFileSync(path.join(webDir, "_expo", "static", "js", "entry-abc.js"), "console.log(1)");
  fs.writeFileSync(path.join(webDir, "manifest.json"), "{}");
  const { createApp } = await import("../app");
  app = await createApp({ root });
});

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.rmSync(webDir, { recursive: true, force: true });
});

beforeEach(() => {
  vi.unstubAllEnvs();
});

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

describe("a shopping item from the phone", () => {
  it("saves one time, and needs a list that exists", async () => {
    const list = await (await send("POST", "/api/shopping/lists", { name: "Groceries" })).json();
    const body = { listId: list.id, name: "milk", quantity: "2", clientId: "item-1" };
    const first = await send("POST", "/api/shopping/items", body);
    const again = await send("POST", "/api/shopping/items", body);
    expect([first.status, again.status]).toEqual([201, 200]);
    expect((await again.json()).id).toBe((await first.json()).id);
    // Other clients send no ID, and can add the same name again.
    for (let i = 0; i < 2; i++) expect((await send("POST", "/api/shopping/items", { listId: list.id, name: "eggs" })).status).toBe(201);
    const { items } = await (await get(`/api/shopping/lists/${list.id}`)).json();
    expect(items.map((i: { name: string }) => i.name)).toEqual(["milk", "eggs", "eggs"]);
    expect((await send("POST", "/api/shopping/items", { listId: 9999, name: "milk" })).status).toBe(404);
  });
});

describe("a fuel entry from the phone", () => {
  it("saves one time with its photos on a real database", async () => {
    const car = await (await send("POST", "/api/vehicles", { name: "Hilux" })).json();
    const body = { date: "2026-12-22", odometer: 210500, litres: 61.2, costTotal: 110, photos: ["fuel/1-ab.jpg"], clientId: "fill-1" };
    const first = await send("POST", `/api/vehicles/${car.id}/fuel`, body);
    const again = await send("POST", `/api/vehicles/${car.id}/fuel`, body);
    expect([first.status, again.status]).toEqual([201, 200]);
    const { fuelLogs } = await (await get(`/api/vehicles/${car.id}`)).json();
    expect(fuelLogs).toHaveLength(1);
    expect(fuelLogs[0]).toMatchObject({ odometer: 210500, photos: ["fuel/1-ab.jpg"], clientId: "fill-1" });
  });
});

describe("router", () => {
  const routes = buildRoutes(
    [
      "api/meals/[date]/route.ts",
      "api/meals/ingredients/route.ts",
      "api/uploads/[...path]/route.ts",
      "api/uploads/route.ts",
      "api/households/[householdId]/tasks/[id]/complete/route.ts",
    ],
    async () => ({})
  );

  it("prefers a static part to a dynamic part", () => {
    expect(matchRoute(routes, "/api/meals/ingredients")?.route.pattern).toBe("/api/meals/ingredients");
    expect(matchRoute(routes, "/api/meals/2026-12-17")?.params).toEqual({ date: "2026-12-17" });
  });

  it("gives a catch-all route the rest of the path", () => {
    expect(matchRoute(routes, "/api/uploads/ab/cd.png")?.params).toEqual({ path: ["ab", "cd.png"] });
    expect(matchRoute(routes, "/api/uploads")?.route.pattern).toBe("/api/uploads");
  });

  it("decodes the params and matches nested routes", () => {
    expect(matchRoute(routes, "/api/households/1/tasks/22/complete")?.params).toEqual({ householdId: "1", id: "22" });
    expect(matchRoute(routes, "/api/meals/a%20b")?.params).toEqual({ date: "a b" });
    expect(matchRoute(routes, "/api/households/1/tasks/22")).toBeNull();
  });
});

describe("API", () => {
  it("reports itself as a Tuis server that needs setup", async () => {
    const res = await get("/api/info");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: "Tuis", apiVersion: 1, needsSetup: true });
  });

  it("keeps data through a full chore cycle", async () => {
    const user = await (await send("POST", "/api/users", { name: "Sam", color: "#3b82f6" })).json();
    expect(user.success).toBe(true);
    const household = await send("POST", "/api/households", { name: "Home", userId: Number(user.id) });
    expect(household.status).toBe(201);
    const hid = Number((await household.json()).id);

    const created = await send("POST", `/api/households/${hid}/tasks`, {
      name: "Clean the oven",
      area: "Kitchen",
      frequency: "Fortnightly",
      assignedTo: Number(user.id),
      extendedNotes: "Use the gel.",
    });
    expect(created.status).toBe(201);
    const taskId = Number((await created.json()).id);

    const done = await send("POST", `/api/households/${hid}/tasks/${taskId}/complete`, { completedBy: Number(user.id) });
    expect(done.status).toBe(200);
    const task = await (await get(`/api/households/${hid}/tasks/${taskId}`)).json();
    expect(task).toMatchObject({ name: "Clean the oven", assignedTo: Number(user.id), extendedNotes: "Use the gel." });
    expect(task.nextDue).toBeTruthy();

    // The data is in the database file, not only in memory.
    const sqlite = new Database(path.join(dataDir, "chore-calendar.db"), { readonly: true });
    const row = sqlite.prepare("SELECT name, extended_notes FROM tasks WHERE id = ?").get(taskId) as { name: string; extended_notes: string };
    sqlite.close();
    expect(row).toEqual({ name: "Clean the oven", extended_notes: "Use the gel." });
  });

  it("keeps the completion, the rating and the review of a new Together idea", async () => {
    const res = await send("POST", "/api/together", {
      title: "Picnic at the lake",
      category: "outdoor",
      status: "done",
      completedDate: "2026-12-14",
      rating: 5,
      review: "Lovely day.",
    });
    expect(res.status).toBe(201);
    const { id } = await res.json();
    const idea = await (await get(`/api/together/${id}`)).json();
    expect(idea).toMatchObject({ completedDate: "2026-12-14", rating: 5, review: "Lovely day." });
  });

  it("keeps the film data of an idea on the real database, and finds the title route before the ID route", async () => {
    vi.stubEnv("TMDB_API_KEY", "");
    expect(await (await get("/api/together/titles?q=dish")).json()).toEqual({ configured: false, results: [] });
    const media = { source: "tmdb", type: "movie", id: 5257, title: "The Dish", fetchedAt: new Date().toISOString() };
    const { id } = await (await send("POST", "/api/together", { title: "The Dish", category: "film", media })).json();
    const idea = await (await get(`/api/together/${id}`)).json();
    expect(JSON.parse(idea.media)).toMatchObject({ id: 5257, title: "The Dish" });
  });

  it("turns on foreign keys, as better-sqlite3 did", async () => {
    // A completion for a chore that does not exist breaks a foreign key.
    const { db } = await import("@/lib/db");
    const { completions } = await import("@/lib/db/schema");
    expect(() => db.insert(completions).values({ taskId: 999_999, completedAt: "2026-12-17" }).run()).toThrow(/FOREIGN KEY/);
  });

  it("answers 404 for an unknown route and 405 for an unknown method", async () => {
    expect((await get("/api/nothing-here")).status).toBe(404);
    const res = await send("PATCH", "/api/info");
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toContain("GET");
  });

  it("asks for a session when the server has a password", async () => {
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    expect((await get("/api/users")).status).toBe(401);
    expect((await get("/api/info")).status).toBe(200);

    expect((await send("POST", "/api/session", { password: "wrong" })).status).toBe(401);
    const signIn = await send("POST", "/api/session", { password: "hunter2" });
    expect(signIn.status).toBe(200);
    const cookie = signIn.headers.get("set-cookie")!;
    expect(cookie).toMatch(/HttpOnly/);
    const session = cookie.split(";")[0];
    expect((await get("/api/users", { cookie: session })).status).toBe(200);
  });

  it("refuses a token on a browser-only route", async () => {
    const res = await get("/api/tokens", { authorization: "Bearer tuis_not_real" });
    expect(res.status).toBe(403);
  });

  it("answers CORS preflights only for allowed origins", async () => {
    vi.stubEnv("TUIS_ALLOWED_ORIGINS", "http://localhost:5182");
    const ok = await app.fetch(new Request(url("/api/tasks"), { method: "OPTIONS", headers: { origin: "http://localhost:5182" } }));
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("http://localhost:5182");
    const no = await app.fetch(new Request(url("/api/tasks"), { method: "OPTIONS", headers: { origin: "http://evil.test" } }));
    expect(no.status).toBe(403);
  });
});

describe("web app", () => {
  it("serves index.html for app routes, with the manifest link", async () => {
    const res = await get("/chores");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Tuis app");
    expect(html).toContain('rel="manifest"');
  });

  it("serves hashed files with a long cache and 404s for missing files", async () => {
    const res = await get("/_expo/static/js/entry-abc.js");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("immutable");
    expect((await get("/_expo/static/js/missing.js")).status).toBe(404);
  });

  it("does not serve files outside the web folder", async () => {
    for (const p of ["/..%2f..%2fetc%2fpasswd", "/%2e%2e/%2e%2e/etc/passwd", "/_expo/../../../etc/passwd"]) {
      const body = await (await get(p)).text();
      expect(body).not.toContain("root:");
    }
  });

  it("sends the old pages to their new addresses", async () => {
    const res = await get("/tasks");
    expect(res.status).toBe(308);
    expect(res.headers.get("location")).toBe("http://localhost/chores");
  });

  it("replaces the old service worker with one that removes itself", async () => {
    const res = await get("/sw.js");
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("unregister");
  });

  it("serves the web app with no session, because it holds no data", async () => {
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    expect((await get("/settings")).status).toBe(200);
  });
});

describe("backups", () => {
  it("copies the database and keeps only the newest copies", async () => {
    const { backupDatabase } = await import("@/lib/db/backup");
    const dbPath = path.join(dataDir, "chore-calendar.db");
    const times = [1, 2, 3].map((n) => new Date(Date.UTC(2026, 11, 17, 10, n)));
    const files = times.map((t) => backupDatabase(dbPath, 2, t));
    expect(files.every(Boolean)).toBe(true);

    const left = fs.readdirSync(path.join(dataDir, "backups")).sort();
    expect(left).toHaveLength(2);
    expect(left[1]).toBe(path.basename(files[2]!));

    const copy = new Database(files[2]!, { readonly: true });
    const count = copy.prepare("SELECT COUNT(*) AS n FROM tasks").get() as { n: number };
    copy.close();
    expect(count.n).toBeGreaterThan(0);
  });

  it("finds a damaged table, and tells the app", async () => {
    const { checkDatabase } = await import("@/lib/db/backup");
    const damaged = path.join(dataDir, "damaged.db");
    const db = new Database(damaged);
    db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO t VALUES (1, 'a'), (2, 'b'), (3, 'c')");
    const page = db.query("SELECT rootpage FROM sqlite_master WHERE name = 't'").get() as { rootpage: number };
    const size = db.query("PRAGMA page_size").get() as { page_size: number };
    db.close();
    expect(checkDatabase(damaged)).toEqual([]);

    // Exchange the first two rows of the page, so that the row IDs are out of order.
    const bytes = fs.readFileSync(damaged);
    const cells = (page.rootpage - 1) * size.page_size + 8;
    const first = bytes.readUInt16BE(cells);
    bytes.writeUInt16BE(bytes.readUInt16BE(cells + 2), cells);
    bytes.writeUInt16BE(first, cells + 2);
    fs.writeFileSync(damaged, bytes);
    expect(checkDatabase(damaged).join()).toContain("out of order");
    expect((await (await get("/api/info")).json()).databaseDamaged).toBe(true);

    fs.writeFileSync(damaged, "this is not a database, and it is long enough to have a header ".repeat(20));
    expect(checkDatabase(damaged)).toHaveLength(1);

    expect(checkDatabase(path.join(dataDir, "chore-calendar.db"))).toEqual([]);
    expect((await (await get("/api/info")).json()).databaseDamaged).toBe(false);
  });

  it("makes no copy when TUIS_BACKUPS is 0 or there is no database", async () => {
    const { backupDatabase } = await import("@/lib/db/backup");
    expect(backupDatabase(path.join(dataDir, "chore-calendar.db"), 0)).toBeNull();
    expect(backupDatabase(path.join(dataDir, "missing.db"), 5)).toBeNull();
  });
});
