import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "@/lib/db/schema";

let testDb: ReturnType<typeof drizzle>;
let sqlite: Database;

vi.mock("@/lib/db", () => ({
  get db() {
    return testDb;
  },
  schema,
}));

import { routeAccess } from "@/lib/auth/scopes";
import { corsHeaders, gate } from "@/lib/auth/gate";
import { createSessionValue, verifySessionValue, checkPassword } from "@/lib/auth/session";
import { createRateLimiter } from "@/lib/auth/rate-limit";
import { hashToken, validateRequest, TOKEN_VERIFIED_HEADER } from "@/lib/auth/validate";

beforeEach(() => {
  sqlite = new Database(":memory:");
  sqlite.exec("PRAGMA foreign_keys = ON");
  testDb = drizzle(sqlite, { schema });
  sqlite.exec(`
    CREATE TABLE personal_access_tokens (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      scopes TEXT NOT NULL,
      last_used_at TEXT,
      expires_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);
});

afterEach(() => {
  sqlite.close();
  vi.unstubAllEnvs();
});

function insertToken(scopes: string[]): string {
  const token = `tuis_${"a".repeat(60)}${Math.random().toString(16).slice(2, 6)}`;
  sqlite
    .prepare("INSERT INTO personal_access_tokens (name, token_hash, scopes) VALUES (?, ?, ?)")
    .run("test", hashToken(token), JSON.stringify(scopes));
  return token;
}

function input(pathname: string, extra: Partial<Parameters<typeof gate>[0]> = {}) {
  return { method: "GET", pathname, authorization: null, sessionCookie: undefined, ...extra };
}

// ─── routeAccess ─────────────────────────────────────────────────────────────

describe("routeAccess", () => {
  it("keeps info, session and pairing claims public", () => {
    expect(routeAccess("/api/info", "GET")).toEqual({ kind: "public" });
    expect(routeAccess("/api/session", "POST")).toEqual({ kind: "public" });
    expect(routeAccess("/api/pair", "POST")).toEqual({ kind: "public" });
  });

  it("keeps pairing-code creation browser-only", () => {
    expect(routeAccess("/api/pair/start", "POST")).toEqual({ kind: "browser-only" });
  });

  it("maps household sub-resources to their area scopes", () => {
    expect(routeAccess("/api/households/1/tasks", "GET")).toEqual({ kind: "scope", scope: "tasks:read" });
    expect(routeAccess("/api/households/1/tasks/5/complete", "POST")).toEqual({ kind: "scope", scope: "tasks:write" });
    expect(routeAccess("/api/households/1/stats/recent-completions", "GET")).toEqual({ kind: "scope", scope: "stats:read" });
    expect(routeAccess("/api/households/1/members", "POST")).toEqual({ kind: "scope", scope: "users:write" });
    expect(routeAccess("/api/households/1/projects/2/items/3", "PATCH")).toEqual({ kind: "scope", scope: "projects:write" });
    expect(routeAccess("/api/households/1/projects", "GET")).toEqual({ kind: "scope", scope: "projects:read" });
    expect(routeAccess("/api/households", "GET")).toEqual({ kind: "scope", scope: "users:read" });
    expect(routeAccess("/api/households/1", "DELETE")).toEqual({ kind: "scope", scope: "users:write" });
  });

  it("refuses unknown household sub-resources to tokens", () => {
    expect(routeAccess("/api/households/1/secrets", "GET")).toEqual({ kind: "browser-only" });
  });

  it("matches prefixes on path segments only", () => {
    expect(routeAccess("/api/tasks/3", "PUT")).toEqual({ kind: "scope", scope: "tasks:write" });
    expect(routeAccess("/api/tasksX", "GET")).toEqual({ kind: "browser-only" });
  });

  it("defaults unmapped routes to browser-only", () => {
    expect(routeAccess("/api/tokens", "POST")).toEqual({ kind: "browser-only" });
    expect(routeAccess("/api/calendar/sync", "POST")).toEqual({ kind: "browser-only" });
  });

  it("lets any token use MCP and uploads", () => {
    expect(routeAccess("/api/mcp", "POST")).toEqual({ kind: "any-token" });
    expect(routeAccess("/api/uploads/a/b.jpg", "GET")).toEqual({ kind: "any-token" });
    expect(routeAccess("/api/files/abc", "GET")).toEqual({ kind: "public" });
    expect(routeAccess("/api/households/1/appliances/2/files", "POST")).toEqual({ kind: "scope", scope: "appliances:write" });
  });
});

// ─── Sessions ────────────────────────────────────────────────────────────────

describe("session cookie", () => {
  it("verifies a fresh session", () => {
    expect(verifySessionValue(createSessionValue("pw"), "pw")).toBe(true);
  });

  it("rejects a session after the password changes", () => {
    expect(verifySessionValue(createSessionValue("old"), "new")).toBe(false);
  });

  it("rejects an expired session", () => {
    const value = createSessionValue("pw", 0);
    expect(verifySessionValue(value, "pw", Date.now())).toBe(false);
  });

  it("rejects a tampered expiry", () => {
    const [v, , sig] = createSessionValue("pw").split(".");
    expect(verifySessionValue(`${v}.${Date.now() + 1e12}.${sig}`, "pw")).toBe(false);
  });

  it("rejects junk", () => {
    expect(verifySessionValue("nope", "pw")).toBe(false);
    expect(verifySessionValue(undefined, "pw")).toBe(false);
  });

  it("checks passwords", () => {
    expect(checkPassword("pw", "pw")).toBe(true);
    expect(checkPassword("pW", "pw")).toBe(false);
    expect(checkPassword(undefined, "pw")).toBe(false);
  });
});

// ─── Rate limiter ────────────────────────────────────────────────────────────

describe("rate limiter", () => {
  it("blocks a client after its failures, then resets after the window", () => {
    const limiter = createRateLimiter({ perClient: 2, global: 100, windowMs: 1000 });
    limiter.fail("a", 0);
    expect(limiter.allowed("a", 0)).toBe(true);
    limiter.fail("a", 0);
    expect(limiter.allowed("a", 0)).toBe(false);
    expect(limiter.allowed("b", 0)).toBe(true);
    expect(limiter.allowed("a", 1001)).toBe(true);
  });

  it("applies a global budget across clients", () => {
    const limiter = createRateLimiter({ perClient: 100, global: 2, windowMs: 1000 });
    limiter.fail("a", 0);
    limiter.fail("b", 0);
    expect(limiter.allowed("c", 0)).toBe(false);
  });
});

// ─── Gate: open mode (no TUIS_PASSWORD) ──────────────────────────────────────

describe("gate in open mode", () => {
  beforeEach(() => vi.stubEnv("TUIS_PASSWORD", ""));

  it("lets requests without a token through, as before", async () => {
    expect(await gate(input("/api/tasks"))).toEqual({ action: "next", verifiedScope: null });
    expect(await gate(input("/"))).toEqual({ action: "next", verifiedScope: null });
  });

  it("checks tokens on household routes (previously ignored)", async () => {
    const token = insertToken(["shopping:read"]);
    const result = await gate(input("/api/households/1/tasks", { authorization: `Bearer ${token}` }));
    expect(result.action).toBe("respond");
    if (result.action === "respond") expect(result.response.status).toBe(403);
  });

  it("rejects an invalid token on household routes", async () => {
    const result = await gate(input("/api/households/1/tasks", { authorization: "Bearer tuis_nope" }));
    expect(result.action).toBe("respond");
    if (result.action === "respond") expect(result.response.status).toBe(401);
  });

  it("marks a valid scoped token as verified", async () => {
    const token = insertToken(["tasks:read"]);
    expect(
      await gate(input("/api/households/1/tasks", { authorization: `Bearer ${token}` }))
    ).toEqual({ action: "next", verifiedScope: "tasks:read" });
  });

  it("refuses tokens on browser-only routes", async () => {
    const token = insertToken(["users:write"]);
    const result = await gate(input("/api/tokens", { method: "POST", authorization: `Bearer ${token}` }));
    expect(result.action).toBe("respond");
    if (result.action === "respond") expect(result.response.status).toBe(403);
  });

  it("accepts any valid token for MCP", async () => {
    const token = insertToken(["stats:read"]);
    expect(
      await gate(input("/api/mcp", { method: "POST", authorization: `Bearer ${token}` }))
    ).toEqual({ action: "next", verifiedScope: "*" });
  });
});

// ─── Gate: password mode ─────────────────────────────────────────────────────

describe("gate with TUIS_PASSWORD", () => {
  beforeEach(() => vi.stubEnv("TUIS_PASSWORD", "hunter2"));

  it("returns 401 for API calls with no credentials", async () => {
    const result = await gate(input("/api/tasks"));
    expect(result.action).toBe("respond");
    if (result.action === "respond") expect(result.response.status).toBe(401);
  });

  it("serves the web app to signed-out browsers, because the app holds no data", async () => {
    expect(await gate(input("/settings"))).toEqual({ action: "next", verifiedScope: null });
  });

  it("serves the public API routes when signed out", async () => {
    expect((await gate(input("/api/info"))).action).toBe("next");
    expect((await gate(input("/api/pair", { method: "POST" }))).action).toBe("next");
  });

  it("accepts a valid session cookie for pages and API calls", async () => {
    const sessionCookie = createSessionValue("hunter2");
    expect((await gate(input("/settings", { sessionCookie }))).action).toBe("next");
    expect((await gate(input("/api/tokens", { sessionCookie }))).action).toBe("next");
  });

  it("accepts a valid token without a session", async () => {
    const token = insertToken(["tasks:read"]);
    expect(
      await gate(input("/api/tasks", { authorization: `Bearer ${token}` }))
    ).toEqual({ action: "next", verifiedScope: "tasks:read" });
  });
});

// ─── validateRequest ─────────────────────────────────────────────────────────

describe("validateRequest", () => {
  it("skips the database check when the proxy verified the same scope", async () => {
    const request = new Request("http://localhost/api/tasks", {
      headers: { authorization: "Bearer tuis_unknown", [TOKEN_VERIFIED_HEADER]: "tasks:read" },
    });
    expect(await validateRequest(request, "tasks:read")).toBeNull();
  });

  it("checks again when the proxy verified a different scope", async () => {
    const request = new Request("http://localhost/api/tasks", {
      headers: { authorization: "Bearer tuis_unknown", [TOKEN_VERIFIED_HEADER]: "tasks:read" },
    });
    expect((await validateRequest(request, "tasks:write"))?.status).toBe(401);
  });

  it("still checks the token when called without the proxy", async () => {
    const request = new Request("http://localhost/api/tasks", {
      headers: { authorization: "Bearer tuis_unknown" },
    });
    expect((await validateRequest(request, "tasks:read"))?.status).toBe(401);
  });
});

// ─── CORS ────────────────────────────────────────────────────────────────────

describe("corsHeaders", () => {
  it("allows only listed origins", () => {
    vi.stubEnv("TUIS_ALLOWED_ORIGINS", "http://localhost:5182, https://app.example/");
    expect(corsHeaders("http://localhost:5182")?.["Access-Control-Allow-Origin"]).toBe("http://localhost:5182");
    expect(corsHeaders("https://app.example")).not.toBeNull();
    expect(corsHeaders("https://evil.example")).toBeNull();
    expect(corsHeaders(null)).toBeNull();
  });

  it("allows nothing by default", () => {
    vi.stubEnv("TUIS_ALLOWED_ORIGINS", "");
    expect(corsHeaders("http://localhost:5182")).toBeNull();
  });
});
