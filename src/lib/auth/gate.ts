import { NextResponse } from "@/lib/http";
import { routeAccess } from "./scopes";
import { validateBearer } from "./validate";
import { authPassword, verifySessionValue } from "./session";

export type GateResult =
  | { action: "next"; verifiedScope: string | null }
  | { action: "respond"; response: NextResponse };

export interface GateInput {
  method: string;
  pathname: string;
  authorization: string | null;
  sessionCookie: string | undefined;
}

/**
 * Decide whether a request may reach an API route. Runs in src/server for
 * every /api request. The web app itself is public: it holds no data, and it
 * asks for the password when the API answers 401.
 */
export async function gate(input: GateInput): Promise<GateResult> {
  const password = authPassword();
  const isApi = input.pathname === "/api" || input.pathname.startsWith("/api/");

  if (!isApi) return { action: "next", verifiedScope: null };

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
