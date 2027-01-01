import fs from "fs";
import os from "os";
import path from "path";
import { Database } from "bun:sqlite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkSvg, itemCost, parsePush, slug } from "@/lib/projects";
import { printable } from "@/lib/projectPdf";
import { planProjectPrompt } from "@/lib/mcp/server";

// Projects end to end through the real server on a temporary data folder:
// the push, the merge that keeps the household's edits, the checks, and the
// access control.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-projects-"));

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
let vendorId: number;
let otherVendorId: number;

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect x="0" y="0" width="100" height="50" fill="#ccc"/><text x="10" y="30">Patio</text></svg>';

const PLAN = {
  title: "Move the shed and lay a patio",
  summary: "Move the shed to the back corner. Lay a 4 × 3 m paved patio.",
  budget: 3000,
  targetDate: "2027-03-01",
  note: "First plan",
  materials: [
    { key: "pavers", section: "Paving", name: "Pavers 400 × 400", quantity: 75, unit: "each", unitPrice: 6.5, supplier: "Bunnings", priceDate: "2026-12-20" },
    { key: "road-base", section: "Base", name: "Road base", quantity: 1.5, unit: "tonne", unitPrice: 80 },
    { key: "sand", section: "Base", name: "Bedding sand", quantity: 0.5, unit: "tonne" },
  ],
  equipment: [
    { key: "compactor", name: "Plate compactor", source: "hire", unitPrice: 95 },
    { key: "spade", name: "Spade", source: "owned" },
  ],
  steps: [
    { key: "dbyd", phase: "Before", title: "Lodge a Before You Dig Australia enquiry" },
    { key: "excavate", phase: "Day 1", title: "Dig out 150 mm", body: "Mark the area with string lines.", diagram: "section" },
  ],
  questions: [{ key: "permit", text: "Does the patio need a permit?" }],
  diagrams: [
    { key: "section", title: "Cross-section", svg: SVG },
    { key: "costs", title: "Costs", chart: { type: "pie", unit: "$", data: [{ label: "Pavers", value: 487.5 }, { label: "Base", value: 120 }] } },
  ],
};

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  process.env.TUIS_WEB_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });

  sam = Number((await json(send("POST", "/api/users", { name: "Sam", color: "#3b82f6" }))).id);
  hid = Number((await json(send("POST", "/api/households", { name: "Home", userId: sam }))).id);
  otherHid = Number((await json(send("POST", "/api/households", { name: "Beach house", userId: sam }))).id);
  vendorId = Number((await json(send("POST", `/api/households/${hid}/vendors`, { name: "Dig It Landscaping" }))).id);
  otherVendorId = Number((await json(send("POST", `/api/households/${otherHid}/vendors`, { name: "Elsewhere" }))).id);
});

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

async function create(body: unknown = PLAN) {
  const res = await send("POST", `/api/households/${hid}/projects`, body);
  expect(res.status).toBe(201);
  return (await res.json()) as { id: number; version: number; created: boolean };
}

const detail = (id: number, h = hid) => json(get(`/api/households/${h}/projects/${id}`));
const push = (id: number, body: unknown) => send("PUT", `/api/households/${hid}/projects/${id}`, body);
const item = (p: { materials: { key: string }[] }, key: string) => p.materials.find((m) => m.key === key) as Record<string, unknown>;

describe("creating a project", () => {
  it("stores the full plan with totals", async () => {
    const { id, version, created } = await create();
    expect(version).toBe(1);
    expect(created).toBe(true);
    const p = await detail(id);
    expect(p.title).toBe(PLAN.title);
    expect(p.status).toBe("planning");
    expect(p.materials.map((m: { key: string }) => m.key)).toEqual(["pavers", "road-base", "sand"]);
    expect(item(p, "pavers").cost).toBe(487.5);
    expect(item(p, "sand").cost).toBeNull();
    expect(p.steps[1]).toMatchObject({ name: "Dig out 150 mm", section: "Day 1", diagramKey: "section", body: "Mark the area with string lines." });
    expect(p.questions[0]).toMatchObject({ name: "Does the patio need a permit?", done: false });
    expect(p.diagrams[0]).toMatchObject({ key: "section", kind: "svg", svg: SVG });
    expect(p.diagrams[1].chart).toEqual({ type: "pie", unit: "$", data: [{ label: "Pavers", value: 487.5 }, { label: "Base", value: 120 }] });
    // Hire costs money. Owned equipment costs nothing.
    expect(p.totals).toMatchObject({ materials: 607.5, equipment: 95, total: 702.5, spent: 0, unpriced: 1, steps: 2, stepsDone: 0, openQuestions: 1 });
    expect(p.versions).toEqual([expect.objectContaining({ version: 1, note: "First plan" })]);
  });

  it("creates an empty project from a title only, as the app does", async () => {
    const { id } = await create({ title: "Paint the fence" });
    const p = await detail(id);
    expect(p.materials).toEqual([]);
    expect(p.totals.total).toBe(0);
  });

  it("makes a key from the name when the push has none", async () => {
    const { id } = await create({ title: "Keys", materials: [{ name: "Cement bags" }, { name: "Cement bags" }] });
    const p = await detail(id);
    expect(p.materials.map((m: { key: string }) => m.key)).toEqual(["cement-bags", "cement-bags-2"]);
  });

  it("lists the projects of the household only, with totals", async () => {
    const { id } = await create();
    const list = await json(get(`/api/households/${hid}/projects`));
    expect(list.find((p: { id: number }) => p.id === id).totals.total).toBe(702.5);
    expect(await json(get(`/api/households/${otherHid}/projects`))).toEqual([]);
    expect((await get(`/api/households/${otherHid}/projects/${id}`)).status).toBe(404);
    expect((await push(id + 1000, { title: "x" })).status).toBe(404);
  });
});

describe("checks before any write", () => {
  const bad: [string, unknown, RegExp][] = [
    ["no title", { summary: "x" }, /title is required/],
    ["a script in an SVG", { title: "x", diagrams: [{ key: "a", title: "A", svg: '<svg><script>alert(1)</script></svg>' }] }, /script/],
    ["an external image link", { title: "x", diagrams: [{ key: "a", title: "A", svg: '<svg><use href="https://evil.example/x.svg#a"/></svg>' }] }, /link/],
    ["an event attribute", { title: "x", diagrams: [{ key: "a", title: "A", svg: '<svg><rect onclick="x()"/></svg>' }] }, /event attribute/],
    ["a chart with no data", { title: "x", diagrams: [{ key: "a", title: "A", chart: { type: "bar", data: [] } }] }, /data/],
    ["a timeline that ends first", { title: "x", diagrams: [{ key: "a", title: "A", chart: { type: "timeline", items: [{ label: "Dig", start: "2027-01-05", end: "2027-01-01" }] } }] }, /end/],
    ["a key used twice", { title: "x", materials: [{ key: "a", name: "A" }, { key: "a", name: "B" }] }, /used twice/],
    ["a negative price", { title: "x", materials: [{ name: "A", unitPrice: -1 }] }, /0 or more/],
    ["a link that is not http", { title: "x", materials: [{ name: "A", url: "javascript:alert(1)" }] }, /http/],
    ["an unknown source", { title: "x", equipment: [{ name: "A", source: "steal" }] }, /source/],
    ["a bad date", { title: "x", targetDate: "2027-02-30" }, /YYYY-MM-DD/],
    ["a step with no title", { title: "x", steps: [{ body: "x" }] }, /title is required/],
  ];

  for (const [what, body, error] of bad) {
    it(`refuses ${what}`, async () => {
      const before = (await json(get(`/api/households/${hid}/projects`))).length;
      const res = await send("POST", `/api/households/${hid}/projects`, body);
      expect(res.status).toBe(400);
      expect((await res.json()).error).toMatch(error);
      expect((await json(get(`/api/households/${hid}/projects`))).length).toBe(before);
    });
  }

  it("refuses a vendor of another household, and accepts its own", async () => {
    const res = await send("POST", `/api/households/${hid}/projects`, { title: "x", materials: [{ name: "Labour", vendorId: otherVendorId }] });
    expect(res.status).toBe(400);
    const { id } = await create({ title: "Own vendor", materials: [{ name: "Labour", vendorId }] });
    expect((await detail(id)).materials[0].vendorId).toBe(vendorId);
  });

  it("leaves a project unchanged when a push is refused", async () => {
    const { id } = await create();
    const res = await push(id, { materials: [{ name: "A" }, { name: "B", quantity: "lots" }] });
    expect(res.status).toBe(400);
    const p = await detail(id);
    expect(p.version).toBe(1);
    expect(p.materials).toHaveLength(3);
  });
});

describe("a new push keeps the household's work", () => {
  it("keeps a price that the household corrected and the ticks", async () => {
    const { id } = await create();
    const p = await detail(id);
    const pavers = item(p, "pavers");
    await send("PATCH", `/api/households/${hid}/projects/${id}/items/${pavers.id}`, { unitPrice: 5.9, done: true, userId: sam });
    const step = p.steps[0];
    await send("PATCH", `/api/households/${hid}/projects/${id}/items/${step.id}`, { done: true });

    const res = await push(id, { ...PLAN, materials: PLAN.materials.map((m) => (m.key === "pavers" ? { ...m, unitPrice: 7.2, quantity: 80 } : m)) });
    expect(res.status).toBe(200);
    const outcome = await res.json();
    expect(outcome.version).toBe(2);
    expect(outcome.kept).toEqual(["materials.pavers.unitPrice"]);

    const after = await detail(id);
    const paversAfter = item(after, "pavers");
    expect(paversAfter).toMatchObject({ unitPrice: 5.9, quantity: 80, done: true, doneBy: sam, edited: ["unitPrice"] });
    expect(paversAfter.cost).toBe(472);
    expect(after.steps[0].done).toBe(true);
    expect(after.totals.spent).toBe(472);
  });

  it("drops a used item and deletes an unused one", async () => {
    const { id } = await create();
    const p = await detail(id);
    await send("PATCH", `/api/households/${hid}/projects/${id}/items/${item(p, "road-base").id}`, { done: true });

    const res = await push(id, { materials: [PLAN.materials[0]] });
    expect((await res.json()).dropped).toEqual(["materials.road-base"]);
    const after = await detail(id);
    expect(after.materials.map((m: { key: string; dropped: boolean }) => [m.key, m.dropped])).toEqual([
      ["pavers", false],
      ["road-base", true],
    ]);
    // A dropped item does not count in the totals.
    expect(after.totals.materials).toBe(487.5);

    // When the item comes back in a later push, it is live again with its tick.
    await push(id, { materials: PLAN.materials });
    expect(item(await detail(id), "road-base")).toMatchObject({ dropped: false, done: true });
  });

  it("never touches items that the household added", async () => {
    const { id } = await create();
    const res = await send("POST", `/api/households/${hid}/projects/${id}/items`, { kind: "material", name: "Weed mat", quantity: 12, unit: "m²", unitPrice: 2 });
    expect(res.status).toBe(201);
    await push(id, { materials: [] });
    const after = await detail(id);
    expect(after.materials).toEqual([expect.objectContaining({ name: "Weed mat", origin: "user", cost: 24 })]);
  });

  it("leaves out lists alone and clears empty ones", async () => {
    const { id } = await create();
    await push(id, { title: "Patio only", steps: [] });
    const after = await detail(id);
    expect(after.title).toBe("Patio only");
    expect(after.materials).toHaveLength(3);
    expect(after.steps).toEqual([]);
    expect(after.diagrams).toHaveLength(2);
  });

  it("keeps an item that the household removed out of the plan, until restored", async () => {
    const { id } = await create();
    const sand = item(await detail(id), "sand");
    await send("DELETE", `/api/households/${hid}/projects/${id}/items/${sand.id}`);
    await push(id, { materials: PLAN.materials });
    expect(item(await detail(id), "sand")).toMatchObject({ dropped: true, removed: true });

    await send("PATCH", `/api/households/${hid}/projects/${id}/items/${sand.id}`, { restore: true });
    expect(item(await detail(id), "sand")).toMatchObject({ dropped: false, removed: false });
  });

  it("deletes an item that the household added when removed", async () => {
    const { id } = await create({ title: "x" });
    const p = await json(send("POST", `/api/households/${hid}/projects/${id}/items`, { kind: "step", name: "Call the council" }));
    await send("DELETE", `/api/households/${hid}/projects/${id}/items/${p.steps[0].id}`);
    expect((await detail(id)).steps).toEqual([]);
  });

  it("keeps the household's answer to a question and the status", async () => {
    const { id } = await create();
    const q = (await detail(id)).questions[0];
    await send("PATCH", `/api/households/${hid}/projects/${id}/items/${q.id}`, { done: true, body: "No permit: under 10 m² roof" });
    await send("PATCH", `/api/households/${hid}/projects/${id}`, { status: "in_progress", notes: "Started" });

    const res = await push(id, { status: "ready", questions: [{ key: "permit", text: "Does the patio need a permit?", resolved: false }] });
    const outcome = await res.json();
    expect(outcome.kept).toEqual(expect.arrayContaining(["project.status", "questions.permit.body", "questions.permit.done"]));
    const after = await detail(id);
    expect(after.status).toBe("in_progress");
    expect(after.notes).toBe("Started");
    expect(after.questions[0]).toMatchObject({ done: true, body: "No permit: under 10 m² roof" });
  });

  it("warns about a step that names a missing diagram", async () => {
    const { id } = await create();
    const res = await push(id, { steps: [{ title: "Lay pavers", diagram: "pattern" }] });
    expect((await res.json()).warnings).toEqual([expect.stringContaining('"pattern"')]);
  });

  it("keeps each push in the version history", async () => {
    const { id } = await create();
    await push(id, { note: "Bigger patio", budget: 3500 });
    const p = await detail(id);
    expect(p.versions.map((v: { version: number; note: string }) => [v.version, v.note])).toEqual([
      [1, "First plan"],
      [2, "Bigger patio"],
    ]);
    const v1 = await json(get(`/api/households/${hid}/projects/${id}/versions/1`));
    expect(v1.plan.materials[0]).toMatchObject({ key: "pavers", unitPrice: 6.5 });
    expect(v1.plan.diagrams[1].chart.type).toBe("pie");
    expect((await get(`/api/households/${hid}/projects/${id}/versions/9`)).status).toBe(404);
  });

  it("deletes a project with its items, diagrams and versions", async () => {
    const { id } = await create();
    expect((await send("DELETE", `/api/households/${hid}/projects/${id}`)).status).toBe(200);
    expect((await get(`/api/households/${hid}/projects/${id}`)).status).toBe(404);
    const db = new Database(path.join(dataDir, "chore-calendar.db"), { readonly: true });
    for (const table of ["project_items", "project_diagrams", "project_versions"]) {
      expect((db.query(`SELECT COUNT(*) AS n FROM ${table} WHERE project_id = ?`).get(id) as { n: number }).n).toBe(0);
    }
    db.close();
  });
});

describe("access", () => {
  async function token(scopes: string[]) {
    const res = await send("POST", "/api/tokens", { name: `t-${scopes.join("-")}`, scopes });
    expect(res.status).toBe(201);
    return (await res.json()).token as string;
  }

  it("needs projects:read to read and projects:write to push", async () => {
    const { id } = await create();
    const reader = { authorization: `Bearer ${await token(["projects:read"])}` };
    const other = { authorization: `Bearer ${await token(["recipes:read"])}` };
    expect((await get(`/api/households/${hid}/projects/${id}`, reader)).status).toBe(200);
    expect((await get(`/api/households/${hid}/projects/${id}`, other)).status).toBe(403);
    expect((await send("PUT", `/api/households/${hid}/projects/${id}`, { title: "x" }, reader)).status).toBe(403);
  });

  it("gives the new scopes to device tokens only", async () => {
    const { grantDeviceScopes } = await import("@/lib/db");
    const db = new Database(":memory:");
    db.exec("CREATE TABLE personal_access_tokens (id INTEGER PRIMARY KEY, name TEXT, scopes TEXT)");
    db.exec(`INSERT INTO personal_access_tokens (name, scopes) VALUES ('Device: Phone', '["tasks:read"]'), ('Feed', '["tasks:read"]')`);
    grantDeviceScopes(db, ["projects:read", "projects:write"]);
    grantDeviceScopes(db, ["projects:read", "projects:write"]);
    const rows = db.query("SELECT name, scopes FROM personal_access_tokens ORDER BY id").all() as { name: string; scopes: string }[];
    expect(JSON.parse(rows[0].scopes)).toEqual(["tasks:read", "projects:read", "projects:write"]);
    expect(JSON.parse(rows[1].scopes)).toEqual(["tasks:read"]);
  });
});

describe("the PDF of a project", () => {
  const pdfOf = async (id: number, headers?: Record<string, string>) => {
    const res = await get(`/api/households/${hid}/projects/${id}/pdf`, headers);
    expect(res.status).toBe(200);
    const link = (await res.json()) as { url: string; name: string };
    const file = await get(link.url);
    return { link, file, text: Buffer.from(await file.arrayBuffer()).toString("latin1") };
  };
  const pages = (text: string) => text.match(/\/Type \/Page\b/g)?.length ?? 0;
  // Each drawing has one mask, which is an image too. So count the links to the masks.
  const images = (text: string) => text.match(/\/SMask \d+ 0 R/g)?.length ?? 0;

  it("gives a link to a PDF that the browser shows, with the drawings in it", async () => {
    const { id } = await create();
    const { link, file, text } = await pdfOf(id);
    expect(link.name).toBe("Move the shed and lay a patio.pdf");
    expect(file.headers.get("content-type")).toBe("application/pdf");
    expect(file.headers.get("content-disposition")).toMatch(/^inline/);
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(pages(text)).toBeGreaterThan(0);
    expect(images(text)).toBe(1);
  });

  it("makes a PDF of an empty project, and of a title with a slash", async () => {
    const { id } = await create({ title: "Deck/patio" });
    const { link, text } = await pdfOf(id);
    expect(link.name).toBe("Deck patio.pdf");
    expect(pages(text)).toBe(1);
  });

  it("continues on more pages for a long plan", async () => {
    const { id } = await create({
      title: "Long",
      materials: Array.from({ length: 120 }, (_, i) => ({ name: `Bracket ${i}`, quantity: 1, unitPrice: 2 })),
      steps: [{ title: "Read", body: "A long sentence about the work. ".repeat(500) }],
    });
    expect(pages((await pdfOf(id)).text)).toBeGreaterThan(5);
  });

  it("still makes the PDF when a drawing is broken or too tall", async () => {
    const { id } = await create({
      title: "Broken",
      diagrams: [
        { key: "broken", title: "Broken", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><g></svg>' },
        { key: "tall", title: "Tall", svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 9000"><rect width="1" height="9000"/></svg>' },
        { key: "good", title: "Good", svg: SVG },
      ],
    });
    expect(images((await pdfOf(id)).text)).toBe(1);
  });

  it("leaves the site plan out for a token that cannot read sites", async () => {
    const site = await json(send("POST", `/api/households/${hid}/sites`, { name: "Block" }));
    const shape = { points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]] };
    const { id } = await create({ title: "Patio", site: { siteId: site.id, add: [{ key: "patio", kind: "surface", geometry: shape }], remove: [] } });
    const token = async (scopes: string[]) => ({ authorization: `Bearer ${(await json(send("POST", "/api/tokens", { name: scopes.join(), scopes }))).token}` });
    expect(images((await pdfOf(id)).text)).toBe(1);
    expect(images((await pdfOf(id, await token(["projects:read", "sites:read"]))).text)).toBe(1);
    expect(images((await pdfOf(id, await token(["projects:read"]))).text)).toBe(0);
  });

  it("refuses a project of another household and a token with no scope", async () => {
    const { id } = await create();
    expect((await get(`/api/households/${otherHid}/projects/${id}/pdf`)).status).toBe(404);
    const { token } = await json(send("POST", "/api/tokens", { name: "recipes", scopes: ["recipes:read"] }));
    expect((await get(`/api/households/${hid}/projects/${id}/pdf`, { authorization: `Bearer ${token}` })).status).toBe(403);
  });

  it("removes emoji, which the font cannot print", () => {
    expect(printable("Dig ⚠️, then rest 🎉 and   drink 👍🏽")).toBe("Dig, then rest and drink");
    expect(printable("4 × 3 m² → 90° ✓ ©")).toBe("4 × 3 m² → 90° ✓ ©");
  });

  it("uses the same words as the app", () => {
    expect(fs.readFileSync(path.join(root, "apps/mobile/src/lib/projectText.ts"), "utf8")).toBe(fs.readFileSync(path.join(root, "src/lib/projectText.ts"), "utf8"));
  });
});

describe("helpers", () => {
  it("accepts a plain SVG with internal links", () => {
    expect(checkSvg(SVG)).toBeNull();
    expect(checkSvg('<?xml version="1.0"?>\n<svg viewBox="0 0 10 10"><defs><marker id="m"/></defs><path d="M0 0L10 10" marker-end="url(#m)"/><use href="#m"/></svg>')).toBeNull();
    expect(checkSvg("<div>no</div>")).toMatch(/start with <svg/);
    expect(checkSvg('<svg><image href="data:image/png;base64,AAA"/></svg>')).toMatch(/cannot contain/);
  });

  it("works out costs", () => {
    expect(itemCost({ kind: "material", quantity: 3, unitPrice: 1.1, source: null })).toBe(3.3);
    expect(itemCost({ kind: "material", quantity: null, unitPrice: 20, source: null })).toBe(20);
    expect(itemCost({ kind: "equipment", quantity: 1, unitPrice: 50, source: "borrow" })).toBe(0);
    expect(itemCost({ kind: "step", quantity: 1, unitPrice: 50, source: null })).toBeNull();
  });

  it("makes keys and reads the push names", () => {
    expect(slug("Pavers 400 × 400 mm!")).toBe("pavers-400-400-mm");
    const parsed = parsePush({ title: "x", steps: [{ title: "Dig", phase: "Day 1", diagram: "plan" }], questions: [{ text: "Permit?", answer: "No", resolved: true }] }, true);
    expect(parsed).toMatchObject({
      ok: { items: { step: [{ key: "dig", values: { name: "Dig", section: "Day 1", diagramKey: "plan" } }], question: [{ values: { name: "Permit?", body: "No", done: true } }] } },
    });
  });

  it("puts the idea and the rules in the interview prompt", () => {
    const text = planProjectPrompt("Move the garden shed", "3");
    expect(text).toContain("Move the garden shed");
    expect(text).toContain("household 3");
    expect(text).toContain("one question at a time");
    expect(text).toContain("push_project");
  });
});

describe("projects that depend on other projects", () => {
  const base = () => `/api/households/${hid}/projects`;
  const patch = (id: number, body: unknown) => send("PATCH", `${base()}/${id}`, body);

  it("keeps the links, the dates and the timeline", async () => {
    const shed = await create({ title: "Move the shed", durationDays: 3, budget: 200 });
    const boards = await create({ title: "Remove the plinth boards", dependsOn: [shed.id], steps: [{ title: "Pull them off", duration: "2 days" }] });
    expect(await detail(boards.id)).toMatchObject({ dependsOn: [shed.id], durationDays: null, estimatedDays: 2 });

    const timeline = await json(get(`${base()}/timeline`));
    const row = (id: number) => timeline.projects.find((p: { id: number }) => p.id === id);
    expect(row(shed.id)).toMatchObject({ days: 3, durationFrom: "set", cost: 200, costFrom: "budget" });
    expect(row(boards.id)).toMatchObject({ days: 2, durationFrom: "steps", waitsFor: [shed.id] });
    expect(row(boards.id).start > row(shed.id).end).toBe(true);

    // A deleted project takes its links with it, and nothing else.
    expect((await send("DELETE", `${base()}/${shed.id}`)).status).toBe(200);
    expect(await detail(boards.id)).toMatchObject({ title: "Remove the plinth boards", dependsOn: [] });
  });

  it("refuses a loop, itself, and a project of another household", async () => {
    const a = await create({ title: "A" });
    const b = await create({ title: "B", dependsOn: [a.id] });
    const c = await create({ title: "C", dependsOn: [b.id] });
    const loop = await patch(a.id, { dependsOn: [c.id], title: "Changed" });
    expect(loop.status).toBe(400);
    expect((await loop.json()).error).toBe('dependsOn: "C" already waits for "A"');
    expect(await detail(a.id)).toMatchObject({ title: "A", dependsOn: [] });
    expect((await push(a.id, { dependsOn: [c.id] })).status).toBe(400);
    expect((await patch(a.id, { dependsOn: [a.id] })).status).toBe(400);

    const other = await json(send("POST", `/api/households/${otherHid}/projects`, { title: "Elsewhere" }));
    expect((await patch(a.id, { dependsOn: [other.id] })).status).toBe(400);
    for (const bad of [{ dependsOn: "1" }, { dependsOn: [1.5] }, { durationDays: 0 }, { durationDays: 1.5 }, { startDate: "soon" }]) {
      expect((await patch(a.id, bad)).status).toBe(400);
    }
  });

  it("keeps the links that the household changed when Claude pushes again", async () => {
    const a = await create({ title: "A2" });
    const b = await create({ title: "B2" });
    const c = await create({ title: "C2", dependsOn: [a.id] });
    // A push that leaves the list out does not change it.
    await push(c.id, { summary: "More" });
    expect((await detail(c.id)).dependsOn).toEqual([a.id]);
    await push(c.id, { dependsOn: [b.id] });
    expect((await detail(c.id)).dependsOn).toEqual([b.id]);

    expect(await json(patch(c.id, { dependsOn: [a.id, b.id], startDate: "2030-01-01" }))).toMatchObject({ dependsOn: [a.id, b.id], edited: ["startDate", "dependsOn"] });
    const outcome = await json(push(c.id, { dependsOn: [], startDate: "2031-01-01" }));
    expect(outcome.kept).toEqual(["project.startDate", "project.dependsOn"]);
    expect(await detail(c.id)).toMatchObject({ dependsOn: [a.id, b.id], startDate: "2030-01-01" });
  });
});
