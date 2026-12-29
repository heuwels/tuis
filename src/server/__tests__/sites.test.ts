import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer, drawSitePrompt, planProjectPrompt } from "@/lib/mcp/server";

// The site plan, the inventory, project proposals and steps to chores,
// through the real server on a temporary data folder.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-sites-"));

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
let siteId: number;

const BLOCK = { key: "block", kind: "boundary", geometry: { points: [[0, 0], [15000, 0], [15000, 40000], [0, 40000]] }, accuracy: "traced" };
const HOUSE = { key: "house", kind: "building", name: "House", geometry: { points: [[2000, 6000], [13000, 6000], [13000, 20000], [2000, 20000]] }, accuracy: "traced" };
const SHED = { key: "shed", kind: "building", name: "Shed", geometry: { points: [[1000, 30000], [3400, 30000], [3400, 31800], [1000, 31800]] }, accuracy: "guessed" };
const FENCE = { key: "back-fence", kind: "fence", name: "Back fence", geometry: { points: [[0, 40000], [15000, 40000]] }, accuracy: "traced" };
const GATE = { key: "gate", kind: "gate", geometry: { host: "back-fence", offset: 6000, width: 1000 } };
const TAP = { key: "tap", kind: "fixture", name: "Tap", geometry: { at: [13500, 22000] }, accuracy: "measured" };

const base = () => `/api/households/${hid}/sites/${siteId}`;

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  process.env.TUIS_WEB_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });
  sam = Number((await json(send("POST", "/api/users", { name: "Sam", color: "#3b82f6" }))).id);
  hid = Number((await json(send("POST", "/api/households", { name: "Home", userId: sam }))).id);
  otherHid = Number((await json(send("POST", "/api/households", { name: "Beach house", userId: sam }))).id);
});

afterAll(() => {
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe("site plan", () => {
  it("creates a site and adds features", async () => {
    const res = await send("POST", `/api/households/${hid}/sites`, { name: "12 Smith St", northDeg: -20 });
    expect(res.status).toBe(201);
    const site = await res.json();
    siteId = site.id;
    expect(site.northDeg).toBe(340);
    expect(site.features).toEqual([]);

    const put = await json(send("PATCH", base(), { features: [BLOCK, HOUSE, SHED, FENCE, GATE, TAP], reason: "First trace" }));
    expect(put.created).toEqual(["block", "house", "shed", "back-fence", "gate", "tap"]);
    const house = put.site.features.find((f: { key: string }) => f.key === "house");
    expect(house.metrics).toMatchObject({ area: 154, sides: [11000, 14000, 11000, 14000] });

    const list = await json(get(`/api/households/${hid}/sites`));
    expect(list).toMatchObject([{ id: siteId, name: "12 Smith St", features: 6 }]);
  });

  it("replaces a feature by key and refuses broken links", async () => {
    const moved = { ...SHED, geometry: { points: [[11000, 36000], [13400, 36000], [13400, 37800], [11000, 37800]] } };
    const r = await json(send("PATCH", base(), { features: [moved] }));
    expect(r.updated).toEqual(["shed"]);

    const orphan = await send("PATCH", base(), { features: [{ key: "door", kind: "door", geometry: { host: "nowhere", offset: 0, width: 800 } }] });
    expect(orphan.status).toBe(400);
    expect((await orphan.json()).error).toMatch(/host "nowhere"/);

    const long = await send("PATCH", base(), { features: [{ ...GATE, geometry: { host: "back-fence", offset: 14500, width: 1000 } }] });
    expect((await long.json()).error).toMatch(/past the end/);

    const dup = await send("PATCH", base(), { features: [TAP, TAP] });
    expect((await dup.json()).error).toMatch(/used twice/);
  });

  it("will not delete a host without its openings", async () => {
    const refused = await send("DELETE", `${base()}/features/back-fence`);
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toMatch(/gate/);
    // The app may change the name, the notes and the accuracy.
    const named = await json(send("PATCH", `${base()}/features/tap`, { name: "Garden tap", accuracy: "traced" }));
    expect(named).toMatchObject({ name: "Garden tap", accuracy: "traced" });
  });

  it("moves a feature from the app, with a copy first", async () => {
    const patch = (key: string, body: unknown) => send("PATCH", `${base()}/features/${key}`, body);
    const tap = await json(patch("tap", { move: [500, -200] }));
    expect(tap).toMatchObject({ name: "Garden tap", geometry: { type: "point", at: [14000, 21800] } });
    const [last] = await json(get(`${base()}/history`));
    expect(last.reason).toBe("Move tap in the app");
    // The gate slides along its fence.
    expect((await json(patch("gate", { move: [-1000, 3000] }))).geometry).toMatchObject({ host: "back-fence", offset: 5000 });

    for (const move of ["left", [1], [1, "2"], [1, null]]) expect((await patch("tap", { move })).status).toBe(400);
    expect((await patch("tap", { move: [2_000_000, 0] })).status).toBe(400);
    expect((await json(patch("block", { move: [10, 0] }))).error).toMatch(/boundary cannot move/);

    // Put the site back, for the tests below.
    await patch("gate", { move: [1000, 0] });
    expect((await json(patch("tap", { move: [-500, 200] }))).geometry.at).toEqual([13500, 22000]);
  });

  it("measures distances, sizes and the gap to the boundary", async () => {
    const d = await json(send("POST", `${base()}/measure`, { from: "house", to: "shed" }));
    expect(d.distanceMm).toBe(16000);
    expect(d.distanceM).toBe(16);
    const touching = await json(send("POST", `${base()}/measure`, { from: "house", to: [5000, 10000] }));
    expect(touching.distanceMm).toBe(0);
    const shed = await json(send("POST", `${base()}/measure`, { feature: "shed" }));
    expect(shed).toMatchObject({ area: 4.32, gapToBoundaryMm: 1600, accuracy: "guessed" });
    const bad = await send("POST", `${base()}/measure`, { from: "house", to: "pool" });
    expect((await bad.json()).error).toMatch(/pool/);
  });

  it("draws the site as JSON, SVG and PNG", async () => {
    const r = await json(get(`${base()}/render`));
    expect(r.svg).toContain("12 Smith St");
    expect(r.svg).toContain("154 m²");
    const svg = await get(`${base()}/render?format=svg`);
    expect(svg.headers.get("content-type")).toBe("image/svg+xml");
    const png = await get(`${base()}/render?format=png&width=400`);
    expect(png.headers.get("content-type")).toBe("image/png");
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect([...bytes.slice(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
  });

  it("scales to one real length and keeps measured features", async () => {
    // The fence is 15 m in the drawing and 15.3 m for real.
    const r = await json(send("POST", `${base()}/calibrate`, { feature: "back-fence", lengthMm: 15300 }));
    expect(r.factor).toBe(1.02);
    const site = await json(get(base()));
    const fence = site.features.find((f: { key: string }) => f.key === "back-fence");
    const tap = site.features.find((f: { key: string }) => f.key === "tap");
    const shed = site.features.find((f: { key: string }) => f.key === "shed");
    expect(fence.accuracy).toBe("measured");
    expect(fence.metrics.length).toBe(15.3);
    expect(tap.geometry.at).toEqual([13770, 22440]); // traced, so it scaled
    expect(shed.geometry.points[0]).toEqual([11220, 36720]);

    // A measured reference cannot be scaled again.
    const again = await send("POST", `${base()}/calibrate`, { feature: "back-fence", lengthMm: 16000 });
    expect((await again.json()).error).toMatch(/measured already/);
    const silly = await send("POST", `${base()}/calibrate`, { feature: "house", side: 0, lengthMm: 1 });
    expect((await silly.json()).error).toMatch(/Check the length/);
  });

  it("keeps a copy before each change and can undo", async () => {
    const history = await json(get(`${base()}/history`));
    expect(history[0].reason).toMatch(/Calibrate/);
    const beforeCalibrate = history[0];
    const r = await json(send("POST", `${base()}/history/${beforeCalibrate.id}`));
    expect(r.features).toBe(6);
    const site = await json(get(base()));
    expect(site.features.find((f: { key: string }) => f.key === "back-fence").metrics.length).toBe(15);
    // The undo is in the history too, so it can be undone.
    const after = await json(get(`${base()}/history`));
    expect(after[0].reason).toMatch(/Before the undo/);
  });

  it("puts a photo under the drawing", async () => {
    // A 2 × 1 PNG.
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DAwMDAAAAD/wH/AePhAgAAAABJRU5ErkJggg==";
    const r = await json(send("PUT", `${base()}/backdrop`, { imageBase64: png, mmPerPx: 7500, opacity: 0.5 }));
    expect(r).toMatchObject({ widthPx: 2, heightPx: 1, mmPerPx: 7500, opacity: 0.5, x: 0 });
    const site = await json(get(base()));
    expect(site.backdrop.url).toMatch(/^\/api\/uploads\/sites\//);
    const drawn = await json(get(`${base()}/render?backdrop=1`));
    expect(drawn.svg).toContain("data:image/png;base64,");

    const notImage = await send("PUT", `${base()}/backdrop`, { imageBase64: Buffer.from("hello").toString("base64") });
    expect((await notImage.json()).error).toMatch(/PNG or a JPEG/);
    const moved = await json(send("PUT", `${base()}/backdrop`, { x: -500, rotation: 3 }));
    expect(moved).toMatchObject({ x: -500, rotation: 3, mmPerPx: 7500 });
  });

  it("keeps each household's sites apart", async () => {
    expect((await get(`/api/households/${otherHid}/sites/${siteId}`)).status).toBe(404);
    expect((await send("PATCH", `/api/households/${otherHid}/sites/${siteId}`, { features: [TAP] })).status).toBe(404);
    expect((await send("POST", `/api/households/${otherHid}/sites/${siteId}/measure`, { feature: "tap" })).status).toBe(404);
  });
});

describe("inventory and places", () => {
  it("adds things with a place and finds them", async () => {
    await send("PATCH", base(), { features: [{ key: "garage", kind: "room", name: "Garage", geometry: { points: [[2000, 6000], [6000, 6000], [6000, 12000], [2000, 12000]] } }] });
    const drill = await send("POST", `/api/households/${hid}/inventory`, { name: "Drill", category: "Tools", siteId, featureKey: "garage", spot: "Shelf 2" });
    expect(drill.status).toBe(201);
    expect(await drill.json()).toMatchObject({ name: "Drill", place: "Garage", spot: "Shelf 2" });
    await send("POST", `/api/households/${hid}/inventory`, { name: "Tent", category: "Camping", quantity: 1 });

    const found = await json(get(`/api/households/${hid}/inventory?q=garage`));
    expect(found.map((i: { name: string }) => i.name)).toEqual(["Drill"]);
    expect((await json(get(`/api/households/${hid}/inventory`))).length).toBe(2);

    const bad = await send("POST", `/api/households/${hid}/inventory`, { name: "Saw", siteId, featureKey: "attic" });
    expect((await bad.json()).error).toMatch(/attic/);
    const elsewhere = await send("POST", `/api/households/${otherHid}/inventory`, { name: "Saw", siteId });
    expect((await elsewhere.json()).error).toMatch(/not found/);
  });

  it("changes only the fields sent", async () => {
    const [drill] = await json(get(`/api/households/${hid}/inventory?q=drill`));
    const r = await json(send("PATCH", `/api/households/${hid}/inventory/${drill.id}`, { quantity: 2 }));
    expect(r).toMatchObject({ quantity: 2, spot: "Shelf 2", place: "Garage" });
    const cleared = await json(send("PATCH", `/api/households/${hid}/inventory/${drill.id}`, { siteId: null, featureKey: null }));
    expect(cleared).toMatchObject({ siteId: null, featureKey: null, place: null, spot: "Shelf 2" });
  });

  it("keeps the place of an appliance when an old client saves it", async () => {
    const created = await json(send("POST", `/api/households/${hid}/appliances`, { name: "Fridge" }));
    const id = created.id;
    expect((await send("PUT", `/api/appliances/${id}`, { name: "Fridge", siteId, featureKey: "garage" })).status).toBe(200);
    // A save with no place fields leaves the place.
    await send("PUT", `/api/appliances/${id}`, { name: "Fridge", brand: "Fisher" });
    const app1 = await json(get(`/api/appliances/${id}`));
    expect(app1).toMatchObject({ brand: "Fisher", siteId, featureKey: "garage" });
    const bad = await send("PUT", `/api/appliances/${id}`, { name: "Fridge", siteId, featureKey: "moon" });
    expect(bad.status).toBe(400);
  });

  it("places an appliance through the household route, which the app uses", async () => {
    const list = `/api/households/${hid}/appliances`;
    const { id } = await json(send("POST", list, { name: "Freezer", siteId, featureKey: "garage" }));
    expect(await json(get(`${list}/${id}`))).toMatchObject({ siteId, featureKey: "garage" });
    await send("PUT", `${list}/${id}`, { name: "Freezer", brand: "Westinghouse" });
    expect(await json(get(`${list}/${id}`))).toMatchObject({ brand: "Westinghouse", siteId, featureKey: "garage" });
    expect((await send("PUT", `${list}/${id}`, { name: "Freezer", siteId, featureKey: "moon" })).status).toBe(400);
    await send("PUT", `${list}/${id}`, { name: "Freezer", siteId: null, featureKey: null });
    expect(await json(get(`${list}/${id}`))).toMatchObject({ siteId: null, featureKey: null });
    // A household cannot use the site of another household.
    expect((await send("POST", `/api/households/${otherHid}/appliances`, { name: "Kettle", siteId, featureKey: "garage" })).status).toBe(400);
  });

  it("places an appliance through the MCP tool and keeps its other details", async () => {
    const list = `/api/households/${hid}/appliances`;
    const { id } = await json(send("POST", list, { name: "Oven", brand: "Westinghouse", warrantyExpiry: "2028-01-01" }));
    const server = Bun.serve({ port: 0, fetch: app.fetch });
    const mcp = createMcpServer(`http://localhost:${server.port}`);
    const client = new Client({ name: "test", version: "1.0.0" });
    try {
      const [a, b] = InMemoryTransport.createLinkedPair();
      await Promise.all([mcp.connect(a), client.connect(b)]);
      const r = await client.callTool({ name: "update_appliance", arguments: { householdId: hid, id, siteId, featureKey: "garage" } });
      expect(r.isError).toBeFalsy();
    } finally {
      await client.close();
      await server.stop(true);
    }
    expect(await json(get(`${list}/${id}`))).toMatchObject({ name: "Oven", brand: "Westinghouse", warrantyExpiry: "2028-01-01", siteId, featureKey: "garage" });
  });

  it("places a new vehicle", async () => {
    const { id } = await json(send("POST", "/api/vehicles", { name: "Ute", siteId, featureKey: "garage" }));
    expect(await json(get(`/api/vehicles/${id}`))).toMatchObject({ siteId, featureKey: "garage" });
    expect((await send("POST", "/api/vehicles", { name: "Van", siteId, featureKey: "moon" })).status).toBe(400);
  });
});

describe("project proposals", () => {
  let projectId: number;
  const PATIO = { key: "patio", kind: "surface", name: "Patio", props: { material: "paving" }, geometry: { points: [[5000, 21000], [9000, 21000], [9000, 24000], [5000, 24000]] } };

  it("pushes site changes with a plan and draws them", async () => {
    const res = await send("POST", `/api/households/${hid}/projects`, {
      title: "Lay a patio",
      steps: [
        { key: "dig", title: "Dig out 150 mm" },
        { key: "lay", title: "Lay the pavers", body: "Start at the house." },
      ],
      site: { siteId, add: [PATIO], remove: ["shed"] },
    });
    expect(res.status).toBe(201);
    projectId = (await res.json()).id;
    const detail = await json(get(`/api/households/${hid}/projects/${projectId}`));
    expect(detail.site).toMatchObject({ siteId, remove: ["shed"], appliedAt: null, add: [{ key: "patio", kind: "surface", name: "Patio" }] });

    const drawn = await json(get(`${base()}/render?project=${projectId}`));
    expect(drawn.svg).toContain("#2f7a4f");
    // The site itself has not changed.
    const site = await json(get(base()));
    expect(site.features.some((f: { key: string }) => f.key === "patio")).toBe(false);
  });

  it("refuses a site of another household and a bad feature", async () => {
    const other = await json(send("POST", `/api/households/${otherHid}/sites`, { name: "Beach" }));
    const r = await send("PUT", `/api/households/${hid}/projects/${projectId}`, { site: { siteId: other.id, add: [PATIO] } });
    expect((await r.json()).error).toMatch(/not in the household/);
    const bad = await send("PUT", `/api/households/${hid}/projects/${projectId}`, { site: { siteId, add: [{ key: "x", kind: "building", geometry: {} }] } });
    expect((await bad.json()).error).toMatch(/site.add\[0\]/);
  });

  it("applies the changes once, with a copy first", async () => {
    const r = await json(send("POST", `/api/households/${hid}/projects/${projectId}/site`));
    expect(r).toMatchObject({ siteId, added: ["patio"], removed: ["shed"] });
    const site = await json(get(base()));
    const keys = site.features.map((f: { key: string }) => f.key);
    expect(keys).toContain("patio");
    expect(keys).not.toContain("shed");
    const history = await json(get(`${base()}/history`));
    expect(history[0].reason).toBe("Project: Lay a patio");

    expect((await send("POST", `/api/households/${hid}/projects/${projectId}/site`)).status).toBe(409);
    // A later push cannot change applied changes.
    const push = await json(send("PUT", `/api/households/${hid}/projects/${projectId}`, { site: null }));
    expect(push.warnings.join(" ")).toMatch(/in the site plan already/);
    const detail = await json(get(`/api/households/${hid}/projects/${projectId}`));
    expect(detail.site.appliedAt).not.toBeNull();
  });

  it("makes chores from the open steps, once", async () => {
    const r = await send("POST", `/api/households/${hid}/projects/${projectId}/chores`, { startDate: "2027-01-10", spread: true, assignedTo: sam });
    expect(r.status).toBe(201);
    const out = await r.json();
    expect(out.created.map((c: { name: string; nextDue: string }) => [c.name, c.nextDue])).toEqual([
      ["Dig out 150 mm", "2027-01-10"],
      ["Lay the pavers", "2027-01-11"],
    ]);
    const again = await json(send("POST", `/api/households/${hid}/projects/${projectId}/chores`, {}));
    expect(again).toEqual({ created: [], skipped: ["Dig out 150 mm", "Lay the pavers"] });
    const tasks = await json(get(`/api/households/${hid}/tasks`));
    const lay = tasks.find((t: { name: string }) => t.name === "Lay the pavers");
    expect(lay).toMatchObject({ frequency: "once", area: "Lay a patio", extendedNotes: "Start at the house.", assignedTo: sam });
    const stranger = await send("POST", `/api/households/${hid}/projects/${projectId}/chores`, { assignedTo: 9999 });
    expect(stranger.status).toBe(400);
  });
});

describe("access control", () => {
  async function token(scopes: string[]) {
    const res = await send("POST", "/api/tokens", { name: `t-${scopes.join("-")}`, scopes });
    expect(res.status).toBe(201);
    return `Bearer ${(await res.json()).token}`;
  }

  it("needs the site scopes, and lets a reader measure", async () => {
    const reader = { authorization: await token(["sites:read"]) };
    const projectsOnly = { authorization: await token(["projects:read", "projects:write"]) };
    expect((await get(base(), reader)).status).toBe(200);
    expect((await send("POST", `${base()}/measure`, { feature: "house" }, reader)).status).toBe(200);
    expect((await send("PATCH", base(), { name: "x" }, reader)).status).toBe(403);
    expect((await get(base(), projectsOnly)).status).toBe(403);
    expect((await get(`/api/households/${hid}/inventory`, reader)).status).toBe(403);
  });

  it("needs sites:write to apply and tasks:write to make chores", async () => {
    const projectsOnly = { authorization: await token(["projects:read", "projects:write"]) };
    const created = await json(send("POST", `/api/households/${hid}/projects`, { title: "Shed", steps: [{ key: "a", title: "A" }], site: { siteId, remove: ["tap"] } }));
    const apply = await send("POST", `/api/households/${hid}/projects/${created.id}/site`, undefined, projectsOnly);
    expect(apply.status).toBe(403);
    const chores = await send("POST", `/api/households/${hid}/projects/${created.id}/chores`, {}, projectsOnly);
    expect(chores.status).toBe(403);
  });
});

describe("MCP prompts", () => {
  it("tell Claude to read the site plan and trace from a photo", () => {
    expect(planProjectPrompt("Lay a patio", "1")).toMatch(/site_measure/);
    expect(planProjectPrompt("Lay a patio")).toMatch(/list_inventory/);
    const draw = drawSitePrompt("1");
    expect(draw).toMatch(/household 1/);
    expect(draw).toMatch(/site_calibrate/);
    expect(draw).toMatch(/traced/);
  });
});
