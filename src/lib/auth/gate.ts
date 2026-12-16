import { NextResponse } from "next/server";
import { routeAccess } from "./scopes";
import { validateBearer } from "./validate";
import { authPassword, verifySessionValue } from "./session";

export type GateResult =
  | { action: "next"; verifiedScope: string | null }
  | { action: "respond"; response: NextResponse }
  | { action: "login" };

export interface GateInput {
  method: string;
  pathname: string;
  authorization: string | null;
  sessionCookie: string | undefined;
}

/** Pages a signed-out browser may load when a password is set. */
const PUBLIC_PAGES = ["/login"];

/**
 * Decide whether a request may reach its route. Runs in src/proxy.ts for
 * every request except static files.
 */
export async function gate(input: GateInput): Promise<GateResult> {
  const password = authPassword();
  const isApi = input.pathname === "/api" || input.pathname.startsWith("/api/");

  if (!isApi) {
    if (!password || PUBLIC_PAGES.includes(input.pathname)) {
      return { action: "next", verifiedScope: null };
    }
    return verifySessionValue(input.sessionCookie, password)
      ? { action: "next", verifiedScope: null }
      : { action: "login" };
  }

  const access = routeAccess(input.pathname, input.method);
  if (access.kind === "public") return { action: "next", verifiedScope: null };

  if (input.authorization) {
    if (access.kind === "browser-only") {
      return {
        action: "respond",
        response: NextResponse.json(
          { error: "Tokens cannot use this route" },
          { status: 403 }
        ),
      };
    }
    const scope = access.kind === "scope" ? access.scope : null;
    const error = await validateBearer(input.authorization, scope);
    return error
      ? { action: "respond", response: error }
      : { action: "next", verifiedScope: scope ?? "*" };
  }

  if (!password || verifySessionValue(input.sessionCookie, password)) {
    return { action: "next", verifiedScope: null };
  }

  return {
    action: "respond",
    response: NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    ),
  };
}

// ─── CORS ────────────────────────────────────────────────────────────────────

/**
 * Origins from TUIS_ALLOWED_ORIGINS (comma-separated) may call the API from
 * a browser. Native apps send no Origin and need no CORS. Credentials are not
 * allowed cross-origin: those clients must use a bearer token.
 */
export function corsHeaders(origin: string | null): Record<string, string> | null {
  if (!origin) return null;
  const allowed = (process.env.TUIS_ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  if (!allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
