import { Database } from "bun:sqlite";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanName, LINK_MS, makeLink, readLink } from "@/lib/files";
import type { StoredFile } from "@/lib/db/schema";

// The documents of an appliance, on the real server with a temporary data folder.

const root = path.resolve(__dirname, "..", "..", "..");
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tuis-files-"));
let app: { fetch: (request: Request) => Promise<Response> };
let base: string;
let id: number;

const call = (method: string, p: string, body?: string | FormData, headers?: Record<string, string>) => app.fetch(new Request(`http://localhost${p}`, { method, body, headers }));
const post = (p: string, body: object) => call("POST", p, JSON.stringify(body), { "content-type": "application/json" });
const form = (name: string, type: string, data: string | Uint8Array<ArrayBuffer> = "%PDF-1.4 hello", kind = "manual") => {
  const f = new FormData();
  f.append("file", new File([data], name, { type }));
  f.append("kind", kind);
  return f;
};
const onDisk = () => (fs.existsSync(path.join(dataDir, "uploads", "appliances")) ? fs.readdirSync(path.join(dataDir, "uploads", "appliances")) : []);

beforeAll(async () => {
  process.env.TUIS_DATA_DIR = dataDir;
  const { createApp } = await import("../app");
  app = await createApp({ root });
  const user = await (await post("/api/users", { name: "Sam" })).json();
  const home = await (await post("/api/households", { name: "Home", userId: Number(user.id) })).json();
  base = `/api/households/${home.id}/appliances`;
});
afterAll(() => fs.rmSync(dataDir, { recursive: true, force: true }));
beforeEach(async () => {
  vi.unstubAllEnvs();
  id = (await (await post(base, { name: "Dishwasher" })).json()).id;
});

describe("documents of an appliance", () => {
  it("saves a file, lists it, opens it with a link and deletes it", async () => {
    const added = await call("POST", `${base}/${id}/files`, form("Bosch – manual.pdf", "application/pdf"));
    expect(added.status).toBe(201);
    const file = await added.json();
    expect(file).toMatchObject({ kind: "manual", name: "Bosch – manual.pdf", contentType: "application/pdf", size: 14 });
    expect(file).not.toHaveProperty("key");
    expect((await (await call("GET", `${base}/${id}`)).json()).files).toEqual([file]);
    expect(onDisk()).toHaveLength(1);

    const { url } = await (await call("GET", `${base}/${id}/files/${file.id}/link`)).json();
    // The link works with no token, also when the server has a password.
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    const opened = await call("GET", url);
    expect([opened.status, await opened.text()]).toEqual([200, "%PDF-1.4 hello"]);
    expect(opened.headers.get("content-type")).toBe("application/pdf");
    expect(opened.headers.get("content-disposition")).toContain("filename*=UTF-8''Bosch%20%E2%80%93%20manual.pdf");
    expect((await call("GET", "/api/files/wrong")).status).toBe(404);
    expect((await call("GET", `${base}/${id}/files/${file.id}/link`)).status).toBe(401);
    vi.unstubAllEnvs();

    expect((await call("DELETE", `${base}/${id}/files/${file.id}`)).status).toBe(200);
    expect(onDisk()).toHaveLength(0);
    expect((await call("GET", url)).status).toBe(404);
    expect((await call("DELETE", `${base}/${id}/files/${file.id}`)).status).toBe(404);
  });

  it("keeps the files of each appliance apart", async () => {
    const other = (await (await post(base, { name: "Fridge" })).json()).id;
    const file = await (await call("POST", `${base}/${id}/files`, form("a.pdf", "application/pdf"))).json();
    expect((await call("GET", `${base}/${other}/files/${file.id}/link`)).status).toBe(404);
    expect((await call("DELETE", `${base}/${other}/files/${file.id}`)).status).toBe(404);
    expect((await call("GET", `${base.replace(/\d+/, "999")}/${id}/files`)).status).toBe(404);
  });

  it.each(["household", "old"])("deletes the files with the appliance (%s route)", async (route) => {
    await call("POST", `${base}/${id}/files`, form("a.pdf", "application/pdf"));
    const before = onDisk().length;
    expect((await call("DELETE", route === "old" ? `/api/appliances/${id}` : `${base}/${id}`)).status).toBe(200);
    expect(onDisk()).toHaveLength(before - 1);
    const sqlite = new Database(path.join(dataDir, "chore-calendar.db"), { readonly: true });
    expect(sqlite.query("SELECT COUNT(*) AS n FROM files WHERE owner_id = ?").get(id)).toEqual({ n: 0 });
    sqlite.close();
  });

  it("refuses a bad type, a bad kind, an empty file and a large file", async () => {
    const send = async (f: FormData) => (await call("POST", `${base}/${id}/files`, f)).status;
    expect(await send(form("a.html", "text/html"))).toBe(400);
    expect(await send(form("a.pdf", "application/pdf", "x", "secret"))).toBe(400);
    expect(await send(form("a.pdf", "application/pdf", ""))).toBe(400);
    vi.stubEnv("MAX_UPLOAD_SIZE_MB", "1");
    expect(await send(form("a.pdf", "application/pdf", new Uint8Array(1024 * 1024 + 1)))).toBe(413);
    expect((await (await call("GET", `${base}/${id}/files`)).json())).toEqual([]);
  });

  it("keeps the links that the household saved before", async () => {
    const old = (await (await post(base, { name: "Oven", manualUrl: "https://example.com/m.pdf" })).json()).id;
    expect(await (await call("GET", `${base}/${old}`)).json()).toMatchObject({ manualUrl: "https://example.com/m.pdf", files: [] });
  });
});

describe("POST /api/uploads", () => {
  it("does not write outside the uploads folder", async () => {
    const f = form("a.png", "image/png");
    f.append("category", "../../escape");
    expect((await call("POST", "/api/uploads", f)).status).toBe(400);
    expect(fs.existsSync(path.resolve(dataDir, "..", "escape"))).toBe(false);
  });
});

describe("names and links", () => {
  it("cleans a file name", () => {
    expect(cleanName("C:\\docs\\a.pdf", ".pdf")).toBe("a.pdf");
    expect(cleanName("../../etc/passwd", ".pdf")).toBe("passwd.pdf");
    expect(cleanName(" \u0000 ", ".jpg")).toBe("file.jpg");
  });

  it("ends a link after 5 minutes", () => {
    const code = makeLink({ id: 1 } as StoredFile, 1000).split("/").pop()!;
    expect(readLink(code, 1000 + LINK_MS - 1)).toMatchObject({ id: 1 });
    expect(readLink(code, 1000 + LINK_MS)).toBeNull();
  });
});
