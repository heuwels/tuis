import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { NextRequest } from "@/lib/http";
import * as schema from "@/lib/db/schema";

let testDb: ReturnType<typeof drizzle>;
let sqlite: Database;

vi.mock("@/lib/db", () => ({
  get db() {
    return testDb;
  },
  schema,
}));

import { POST as pair } from "@/app/api/pair/route";
import { POST as startPairing } from "@/app/api/pair/start/route";
import { GET as info } from "@/app/api/info/route";
import { GET as sessionState, POST as signIn } from "@/app/api/session/route";
import { credentialLimiter } from "@/lib/auth/rate-limit";
import { normaliseCode } from "@/lib/auth/pairing";
import { SESSION_COOKIE, createSessionValue } from "@/lib/auth/session";
import { hashToken } from "@/lib/auth/validate";

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  testDb = drizzle(sqlite, { schema });
  sqlite.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#3b82f6',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE personal_access_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      scopes TEXT NOT NULL,
      last_used_at TEXT,
      expires_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE pairing_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
  credentialLimiter.reset();
});

afterEach(() => {
  sqlite.close();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`http://localhost${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

async function newCode(): Promise<string> {
  const response = await startPairing();
  expect(response.status).toBe(201);
  return (await response.json()).code;
}

function storedToken(token: string) {
  return sqlite
    .prepare("SELECT name, scopes FROM personal_access_tokens WHERE token_hash = ?")
    .get(hashToken(token)) as { name: string; scopes: string } | undefined;
}

describe("POST /api/pair in open mode", () => {
  beforeEach(() => vi.stubEnv("TUIS_PASSWORD", ""));

  it("gives any device a full-access token", async () => {
    const response = await pair(post("/api/pair", { deviceName: "Kitchen iPad" }));
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.token).toMatch(/^tuis_[0-9a-f]{64}$/);
    const row = storedToken(body.token);
    expect(row?.name).toBe("Device: Kitchen iPad");
    expect(JSON.parse(row!.scopes)).toContain("tasks:write");
  });

  it("names unnamed devices", async () => {
    const body = await (await pair(post("/api/pair", {}))).json();
    expect(body.name).toBe("Device: Device");
  });
});

describe("POST /api/pair with TUIS_PASSWORD", () => {
  beforeEach(() => vi.stubEnv("TUIS_PASSWORD", "hunter2"));

  it("refuses a request with no code or password", async () => {
    expect((await pair(post("/api/pair", { deviceName: "Phone" }))).status).toBe(401);
  });

  it("accepts the server password", async () => {
    const response = await pair(post("/api/pair", { deviceName: "Phone", password: "hunter2" }));
    expect(response.status).toBe(201);
  });

  it("refuses a wrong password", async () => {
    expect((await pair(post("/api/pair", { password: "nope" }))).status).toBe(401);
  });

  it("accepts a pairing code once, in any letter case and with a dash", async () => {
    const code = await newCode();
    const typed = `${code.slice(0, 4).toLowerCase()}-${code.slice(4)}`;
    expect((await pair(post("/api/pair", { code: typed }))).status).toBe(201);
    expect((await pair(post("/api/pair", { code }))).status).toBe(401);
  });

  it("refuses an expired pairing code", async () => {
    const code = await newCode();
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 11 * 60 * 1000);
    expect((await pair(post("/api/pair", { code }))).status).toBe(401);
  });

  it("stores only a hash of the code", async () => {
    const code = await newCode();
    const rows = sqlite.prepare("SELECT code_hash FROM pairing_codes").all() as { code_hash: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0].code_hash).not.toContain(code);
  });

  it("blocks a client after 10 failures", async () => {
    const headers = { "x-forwarded-for": "203.0.113.9" };
    for (let i = 0; i < 10; i++) {
      expect((await pair(post("/api/pair", { password: "nope" }, headers))).status).toBe(401);
    }
    expect((await pair(post("/api/pair", { password: "hunter2" }, headers))).status).toBe(429);
  });
});

describe("normaliseCode", () => {
  it("rejects wrong lengths and ambiguous letters", () => {
    expect(normaliseCode("ABCD")).toBeNull();
    expect(normaliseCode("ABCD-EFG0")).toBeNull();
    expect(normaliseCode(42)).toBeNull();
    expect(normaliseCode("abcd efgh")).toBe("ABCDEFGH");
  });
});

describe("GET /api/info", () => {
  it("reports a fresh open server", async () => {
    vi.stubEnv("TUIS_PASSWORD", "");
    const body = await (await info()).json();
    expect(body).toEqual({ name: "Tuis", apiVersion: 1, needsSetup: true, passwordRequired: false, databaseDamaged: false });
  });

  it("reports password protection and existing users", async () => {
    vi.stubEnv("TUIS_PASSWORD", "hunter2");
    sqlite.prepare("INSERT INTO users (name) VALUES ('Sam')").run();
    const body = await (await info()).json();
    expect(body.needsSetup).toBe(false);
    expect(body.passwordRequired).toBe(true);
  });
});

describe("/api/session", () => {
  beforeEach(() => vi.stubEnv("TUIS_PASSWORD", "hunter2"));

  it("sets an HttpOnly session cookie for the right password", async () => {
    const response = await signIn(post("/api/session", { password: "hunter2" }));
    expect(response.status).toBe(200);
    const cookie = response.cookies.get(SESSION_COOKIE);
    expect(cookie?.value).toMatch(/^v1\./);
    expect(cookie?.httpOnly).toBe(true);
  });

  it("refuses a wrong password", async () => {
    expect((await signIn(post("/api/session", { password: "x" }))).status).toBe(401);
  });

  it("marks the cookie Secure behind an HTTPS proxy", async () => {
    const response = await signIn(
      post("/api/session", { password: "hunter2" }, { "x-forwarded-proto": "https" })
    );
    expect(response.cookies.get(SESSION_COOKIE)?.secure).toBe(true);
  });

  it("reports the sign-in state", async () => {
    const signedOut = await (await sessionState(new NextRequest("http://localhost/api/session"))).json();
    expect(signedOut).toEqual({ passwordRequired: true, signedIn: false });

    const request = new NextRequest("http://localhost/api/session", {
      headers: { cookie: `${SESSION_COOKIE}=${createSessionValue("hunter2")}` },
    });
    expect((await (await sessionState(request)).json()).signedIn).toBe(true);
  });

  it("returns 400 when the server has no password", async () => {
    vi.stubEnv("TUIS_PASSWORD", "");
    expect((await signIn(post("/api/session", { password: "x" }))).status).toBe(400);
  });
});
