import { Database } from "bun:sqlite";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { toVcard, validBirthday, type CardContact } from "@/lib/vcard";

// The address book and its contact files, on the real server with a temporary data folder.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-contacts-"));
let app: { fetch: (request: Request) => Promise<Response> };
let hid: number;
let other: number;
let base: string;

const call = (method: string, p: string, body?: unknown, headers?: Record<string, string>) =>
  app.fetch(new Request(`http://localhost${p}`, { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "content-type": "application/json", ...headers } }));
const json = async (r: Promise<Response>) => (await r).json();

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });
  const user = await json(call("POST", "/api/users", { name: "Sam" }));
  hid = Number((await json(call("POST", "/api/households", { name: "Home", userId: Number(user.id) }))).id);
  other = Number((await json(call("POST", "/api/households", { name: "Shack", userId: Number(user.id) }))).id);
  base = `/api/households/${hid}/contacts`;
});
afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));
beforeEach(async () => {
  vi.unstubAllEnvs();
  for (const c of await json(call("GET", base))) await call("DELETE", `${base}/${c.id}`);
});

describe("contacts", () => {
  it("adds, lists, changes and deletes a contact", async () => {
    const added = await call("POST", base, { firstName: " Nina ", lastName: "Patel", group: "Friends", phones: [{ label: "mobile", value: "0400 000 001" }, { value: " " }], birthday: "--03-12" });
    expect(added.status).toBe(201);
    const nina = await added.json();
    expect(nina).toMatchObject({ householdId: hid, firstName: "Nina", phones: [{ label: "mobile", value: "0400 000 001" }], emails: [], birthday: "--03-12" });
    await call("POST", base, { organisation: "Corner School" });
    expect((await json(call("GET", base))).map((c: CardContact) => c.firstName ?? c.organisation)).toEqual(["Corner School", "Nina"]);

    // Only the fields in the body change.
    const changed = await json(call("PATCH", `${base}/${nina.id}`, { notes: "Next door" }));
    expect(changed).toMatchObject({ lastName: "Patel", notes: "Next door", phones: nina.phones });
    expect((await call("DELETE", `${base}/${nina.id}`)).status).toBe(200);
    expect((await call("GET", `${base}/${nina.id}`)).status).toBe(404);
  });

  it("refuses a contact that is not correct", async () => {
    const status = async (body: unknown) => (await call("POST", base, body)).status;
    expect(await status({ notes: "No name" })).toBe(400);
    expect(await status({ firstName: "A", birthday: "2001-02-29" })).toBe(400);
    expect(await status({ firstName: "A", phones: "0400" })).toBe(400);
    expect(await status({ firstName: "A", phones: [{ label: "fax", value: "1" }] })).toBe(400);
    expect(await status({ firstName: 3 })).toBe(400);
    expect((await call("POST", "/api/households/999/contacts", { firstName: "A" })).status).toBe(404);
    const a = await json(call("POST", base, { firstName: "A" }));
    expect((await call("PATCH", `${base}/${a.id}`, { firstName: null })).status).toBe(400);
  });

  it("keeps the contacts of each household apart, and deletes them with the household", async () => {
    const a = await json(call("POST", `/api/households/${other}/contacts`, { firstName: "A" }));
    expect((await call("GET", `${base}/${a.id}`)).status).toBe(404);
    expect((await call("PATCH", `${base}/${a.id}`, { notes: "x" })).status).toBe(404);
    expect((await call("DELETE", `${base}/${a.id}`)).status).toBe(404);
    expect((await call("GET", `${base}/export?for=ios&id=${a.id}`)).status).toBe(404);
    expect((await call("DELETE", `/api/households/${other}`)).status).toBe(200);
    const sqlite = new Database(path.join(dataDir, "chore-calendar.db"), { readonly: true });
    expect(sqlite.query("SELECT COUNT(*) AS n FROM contacts WHERE id = ?").get(a.id)).toEqual({ n: 0 });
    sqlite.close();
  });

  it("needs the contacts scope", async () => {
    const token = async (scopes: string[]) => ({ authorization: `Bearer ${(await json(call("POST", "/api/tokens", { name: "t", scopes }))).token}` });
    const vendors = await token(["vendors:read"]);
    const reader = await token(["contacts:read"]);
    expect((await call("GET", base, undefined, vendors)).status).toBe(403);
    expect((await call("GET", `${base}/export?for=ios`, undefined, vendors)).status).toBe(403);
    expect((await call("GET", base, undefined, reader)).status).toBe(200);
    expect((await call("POST", base, { firstName: "A" }, reader)).status).toBe(403);
  });
});

describe("export", () => {
  it("makes a link that opens with no token", async () => {
    await call("POST", base, { firstName: "Zoë", group: "Family" });
    await call("POST", base, { firstName: "Bo", group: "Friends" });
    const ios = await json(call("GET", `${base}/export?for=ios`));
    const android = await json(call("GET", `${base}/export?for=android&group=Family`));
    expect([ios.count, android.count, android.name]).toEqual([2, 1, "Family.vcf"]);

    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    const opened = await call("GET", ios.url);
    expect(opened.headers.get("content-type")).toBe("text/vcard; charset=utf-8");
    expect(opened.headers.get("content-disposition")).toMatch(/^inline;/);
    expect((await opened.text()).match(/BEGIN:VCARD/g)).toHaveLength(2);
    const saved = await call("GET", android.url);
    expect(saved.headers.get("content-disposition")).toMatch(/^attachment; filename="Family.vcf"/);
    expect(await saved.text()).toContain("FN:Zoë\r\n");
    expect((await call("GET", `${base}/export?for=ios`)).status).toBe(401);
  });

  it("exports one contact, and refuses a phone that it does not know", async () => {
    await call("POST", base, { firstName: "Bo" });
    const a = await json(call("POST", base, { firstName: "A/B", lastName: "C" }));
    expect(await json(call("GET", `${base}/export?for=ios&id=${a.id}`))).toMatchObject({ count: 1, name: "A B C.vcf" });
    expect((await call("GET", `${base}/export`)).status).toBe(400);
    expect((await call("GET", `${base}/export?for=ios&group=Nobody`)).status).toBe(404);
  });
});

describe("contact files", () => {
  const contact: CardContact = {
    firstName: "Nina", lastName: "Patel; Smith", organisation: null, group: null,
    phones: [{ label: "mobile", value: "0400 000 001" }, { label: "other", value: "+61 2 5550 0000" }],
    emails: [{ label: "other", value: "nina@example.com" }],
    street: "1 High St, Unit 2", suburb: "Fitzroy", state: "VIC", postcode: "3065", country: null,
    birthday: "--03-12", notes: "Line 1\nLine 2",
  };
  const lines = (c: CardContact, book: "ios" | "android") => toVcard(c, book).replace(/\r\n /g, "").trimEnd().split("\r\n");

  it("writes what each phone can read", () => {
    const ios = lines(contact, "ios");
    expect(ios).toContain("N:Patel\\; Smith;Nina;;;");
    expect(ios).toContain("TEL;TYPE=CELL;TYPE=VOICE:0400 000 001");
    expect(ios).toContain("ADR;TYPE=HOME:;;1 High St\\, Unit 2;Fitzroy;VIC;3065;");
    expect(ios).toContain("NOTE:Line 1\\nLine 2");
    expect(ios).toContain("BDAY;VALUE=date;X-APPLE-OMIT-YEAR=1604:1604-03-12");
    expect(ios).toContain("TEL;TYPE=OTHER;TYPE=VOICE:+61 2 5550 0000");
    const android = lines(contact, "android");
    expect(android).toContain("BDAY:--03-12");
    expect(android).toContain("TEL;TYPE=VOICE:+61 2 5550 0000");
    expect(android).toContain("EMAIL;TYPE=INTERNET:nina@example.com");
    const school = { ...contact, firstName: null, lastName: null, organisation: "School", birthday: "1990-01-02" };
    expect(lines(school, "ios")).toEqual(expect.arrayContaining(["FN:School", "X-ABShowAs:COMPANY", "BDAY:1990-01-02"]));
  });

  it("folds long lines at 75 bytes and keeps each character whole", () => {
    const notes = "é🏡".repeat(60);
    const card = toVcard({ ...contact, notes }, "ios");
    for (const line of card.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(card.replace(/\r\n /g, "")).toContain(`NOTE:${notes}\r\n`);
  });

  it("checks a birthday", () => {
    expect(["--02-29", "2000-02-29", "1950-12-31"].every(validBirthday)).toBe(true);
    expect(["--02-30", "2001-02-29", "1950-13-01", "1950-1-1", "12-31"].some(validBirthday)).toBe(false);
  });

  it("is the same file in the app", () => {
    expect(fs.readFileSync(path.join(root, "apps/mobile/src/lib/vcard.ts"), "utf8")).toBe(fs.readFileSync(path.join(root, "src/lib/vcard.ts"), "utf8"));
  });
});
