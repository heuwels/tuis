import fs from "fs";
import os from "os";
import path from "path";
import { format } from "date-fns";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addPeriods, costFigures, dueAfter, dueOn, type PriceEntry } from "@/lib/finance/recurring";

// The recurring costs, end to end through the real server on a temporary data folder.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-recurring-"));
let app: { fetch: (request: Request) => Promise<Response> };
const send = async (method: string, p: string, body?: unknown, headers?: Record<string, string>) => {
  const res = await app.fetch(new Request(`http://localhost${p}`, { method, headers: { "content-type": "application/json", ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }));
  return { status: res.status, body: await res.json() };
};

const month = { everyCount: 1, everyUnit: "month" } as const;
const year = { everyCount: 1, everyUnit: "year" } as const;
const today = format(new Date(), "yyyy-MM-dd");
const inYears = (n: number) => addPeriods(today, year, n);
let base: string;
let otherBase: string;
let hid: number;

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  process.env.TUIS_WEB_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });
  const user = (await send("POST", "/api/users", { name: "Sam", color: "#3b82f6" })).body.id;
  hid = (await send("POST", "/api/households", { name: "Home", userId: user })).body.id;
  const other = (await send("POST", "/api/households", { name: "Beach house", userId: user })).body.id;
  base = `/api/households/${hid}/finance/recurring`;
  otherBase = `/api/households/${other}/finance/recurring`;
});
afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));

describe("the rules", () => {
  const price = (id: number, date: string, amount: number, provider: string | null = null): PriceEntry => ({ id, date, amount, provider, outcome: null, notes: null });
  const cost = { ...year, nextDue: "2026-03-01", autoRenews: true, isEstimate: false, endedOn: null, provider: "AAMI", prices: [price(2, "2025-03-01", 2210), price(1, "2024-03-01", 1840)] };

  it("adds periods and keeps the end of the month", () => {
    expect(addPeriods("2026-01-31", month, 1)).toBe("2026-02-28");
    expect(addPeriods("2026-01-31", month, 2)).toBe("2026-03-31");
    expect(addPeriods("2024-02-29", year, 1)).toBe("2025-02-28");
    expect(addPeriods("2026-01-01", { everyCount: 2, everyUnit: "week" }, -1)).toBe("2025-12-18");
  });

  it("moves the due date of a cost that renews by itself, and leaves another cost late", () => {
    expect(dueOn({ ...cost, ...month, nextDue: "2026-01-31" }, "2026-03-05")).toBe("2026-03-31");
    expect(dueOn({ ...cost, ...month, nextDue: "2026-03-05" }, "2026-03-05")).toBe("2026-03-05");
    expect(dueOn({ ...cost, autoRenews: false }, "2026-04-01")).toBe("2026-03-01");
    expect(dueAfter("2026-03-01", year, "2026-02-10")).toBe("2027-03-01");
    expect(dueAfter("2024-03-01", year, "2026-04-10")).toBe("2027-03-01");
  });

  it("gives the yearly cost, the change and the years with the provider", () => {
    const f = costFigures(cost, "2026-01-01");
    expect(f).toMatchObject({ amount: 2210, yearly: 2210, needsPrice: false, withProviderSince: "2024-03-01" });
    expect(f.change).toMatchObject({ from: 1840, to: 2210, amount: 370 });
    expect(f.change!.percent).toBeCloseTo(20.1, 1);
    expect(costFigures(cost, "2026-03-02").needsPrice).toBe(true);
    expect(costFigures({ ...cost, prices: [price(1, "2024-03-01", 1840, "RACV"), price(2, "2025-03-01", 1500)] }, "2026-01-01").withProviderSince).toBe("2025-03-01");
    expect(costFigures({ ...cost, everyCount: 10 }, "2026-01-01").yearly).toBe(221);
    expect(costFigures({ ...cost, endedOn: "2025-12-01" }, "2026-01-01").yearly).toBe(0);
  });

  it("uses the average of the last 12 months for an estimate", () => {
    const power = { ...cost, everyCount: 3, everyUnit: "month" as const, isEstimate: true, prices: [price(1, "2024-01-01", 9999), price(2, "2025-06-01", 400), price(3, "2025-09-01", 600)] };
    expect(costFigures(power, "2026-01-01")).toMatchObject({ amount: 500, yearly: 2000, change: null });
  });
});

describe("the routes", () => {
  it("saves a cost, records a renewal and moves the due date", async () => {
    const created = await send("POST", base, { name: "Home insurance", kind: "insurance", provider: "AAMI", everyUnit: "year", nextDue: inYears(1), amount: 1840, remindDays: 30 });
    expect(created.status).toBe(201);
    const url = `${base}/${created.body.id}`;
    expect((await send("GET", url)).body).toMatchObject({ yearly: 1840, autoRenews: true, prices: [{ date: today, amount: 1840, provider: "AAMI" }] });

    const renewal = await send("POST", `${url}/prices`, { date: inYears(1), amount: 1700, provider: "RACV", outcome: "switched", renew: true });
    expect(renewal.body).toMatchObject({ success: true, nextDue: inYears(2) });
    // An old price does not move the due date or change the provider.
    expect((await send("POST", `${url}/prices`, { date: inYears(-1), amount: 1500, provider: "GIO" })).body.nextDue).toBe(inYears(2));
    const cost = (await send("GET", url)).body;
    expect(cost).toMatchObject({ provider: "RACV", nextDue: inYears(2), yearly: 1700 });
    expect(cost.prices.map((p: { amount: number }) => p.amount)).toEqual([1700, 1840, 1500]);

    const old = `${url}/prices/${cost.prices[2].id}`;
    expect((await send("PUT", old, { amount: 1550 })).status).toBe(200);
    expect((await send("DELETE", old)).status).toBe(200);
    expect((await send("DELETE", old)).status).toBe(404);
    expect((await send("PUT", url, { endedOn: today })).status).toBe(200);
    expect((await send("GET", url)).body).toMatchObject({ yearly: 0, name: "Home insurance" });
    expect((await send("DELETE", url)).status).toBe(200);
    expect((await send("GET", url)).status).toBe(404);
  });

  it("keeps the households apart", async () => {
    const { id } = (await send("POST", base, { name: "Spotify", kind: "subscription", everyUnit: "month", nextDue: today, amount: 14 })).body;
    expect((await send("GET", otherBase)).body).toEqual([]);
    for (const method of ["GET", "DELETE"]) expect((await send(method, `${otherBase}/${id}`)).status).toBe(404);
    expect((await send("POST", `${otherBase}/${id}/prices`, { date: today, amount: 1 })).status).toBe(404);
  });

  it.each([
    [{ name: "" }, /name/],
    [{ kind: "food" }, /kind/],
    [{ amount: undefined }, /amount/],
    [{ amount: -1 }, /amount/],
    [{ nextDue: "2026-02-30" }, /nextDue/],
    [{ everyCount: 0 }, /everyCount/],
    [{ remindDays: 91 }, /remindDays/],
    [{ vehicleId: 999 }, /vehicle/],
    [{ url: "javascript:alert(1)" }, /url/],
  ])("refuses %o", async (change, message) => {
    const res = await send("POST", base, { name: "X", kind: "bill", everyUnit: "month", nextDue: today, amount: 1, ...change });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(message);
  });

  it("goes with its household", async () => {
    const id = (await send("POST", "/api/households", { name: "Old flat" })).body.id;
    await send("POST", `/api/households/${id}/finance/recurring`, { name: "Water", kind: "bill", everyUnit: "month", nextDue: today, amount: 30 });
    expect((await send("DELETE", `/api/households/${id}`)).status).toBe(200);
  });

  it("needs the finance scope", async () => {
    const { token } = (await send("POST", "/api/tokens", { name: "t", scopes: ["tasks:read"] })).body;
    expect((await send("GET", base, undefined, { authorization: `Bearer ${token}` })).status).toBe(403);
  });
});

describe("vehicles and reminders", () => {
  it("holds the rego and insurance dates of a vehicle in one place, with one reminder", async () => {
    const soon = addPeriods(today, { everyCount: 1, everyUnit: "week" }, 2);
    const vehicleId = (await send("POST", "/api/vehicles", { name: "Bakkie", regoExpiry: "2020-01-01", insuranceExpiry: soon })).body.id;
    const { id } = (await send("POST", base, { name: "Bakkie rego", kind: "bill", isRego: true, vehicleId, everyUnit: "year", nextDue: soon, amount: 850, autoRenews: false, remindDays: 7 })).body;

    expect((await send("GET", `/api/vehicles/${vehicleId}`)).body).toMatchObject({ regoExpiry: soon, regoCostId: id, insuranceExpiry: soon, insuranceCostId: null });
    const dates = (await send("GET", `/api/households/${hid}/reminders`)).body.houseDates as { id: string; leadDays?: number[] }[];
    expect(dates.find((d) => d.id === `cost-${id}`)).toMatchObject({ kind: "recurring", title: "Bakkie rego", date: soon, leadDays: [7] });
    expect(dates.map((d) => d.id)).not.toContain(`vehicle-${vehicleId}-rego`);
    expect(dates.map((d) => d.id)).toContain(`vehicle-${vehicleId}-insurance`);

    // With no reminder on the cost, the vehicle does not bring it back.
    await send("PUT", `${base}/${id}`, { remindDays: null });
    const quiet = (await send("GET", `/api/households/${hid}/reminders`)).body.houseDates as { id: string }[];
    expect(quiet.filter((d) => d.id === `cost-${id}` || d.id === `vehicle-${vehicleId}-rego`)).toEqual([]);

    // The cost stays when the vehicle goes.
    expect((await send("DELETE", `/api/vehicles/${vehicleId}`)).status).toBe(200);
    expect((await send("GET", `${base}/${id}`)).body.vehicleId).toBeNull();
  });
});
