import { createHash } from "crypto";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { personalAccessTokens } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import { routeAccess } from "./scopes";

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export { hashToken };

/**
 * Set by src/proxy.ts after it has checked the bearer token for this request.
 * The value is the scope it checked ("*" for any valid token). The proxy
 * always strips any copy of this header that a client sends.
 */
export const TOKEN_VERIFIED_HEADER = "x-tuis-token-verified";

/**
 * Validate a request against PAT auth.
 *
 * src/proxy.ts is the access-control boundary: it checks tokens, and the
 * TUIS_PASSWORD session when a password is set. Routes call this as a second
 * check, so route handlers stay safe when they are called directly (tests).
 *
 * - No Authorization header → allow (the proxy has already decided)
 * - Proxy already verified the token for this scope → allow
 * - Bearer token present → validate hash, expiry, scope
 * Returns null if allowed, or a NextResponse error.
 */
export async function validateRequest(
  request: Request,
  requiredScope: string
): Promise<NextResponse | null> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) return null;
  if (request.headers.get(TOKEN_VERIFIED_HEADER) === requiredScope) return null;
  return validateBearer(authHeader, requiredScope);
}

/**
 * Check an Authorization header value. `requiredScope` null means any valid
 * token is enough.
 */
export async function validateBearer(
  authHeader: string,
  requiredScope: string | null
): Promise<NextResponse | null> {
  if (!authHeader.startsWith("Bearer ")) {
    return NextResponse.json(
      { error: "Invalid authorization header" },
      { status: 401 }
    );
  }

  const rawToken = authHeader.slice(7);
  if (!rawToken.startsWith("tuis_")) {
    return NextResponse.json(
      { error: "Invalid token format" },
      { status: 401 }
    );
  }

  const hash = hashToken(rawToken);
  const results = await db
    .select()
    .from(personalAccessTokens)
    .where(eq(personalAccessTokens.tokenHash, hash))
    .limit(1);

  if (results.length === 0) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const pat = results[0];

  // Check expiry — reject if expiresAt is set and is a valid past date
  if (pat.expiresAt) {
    const expiry = new Date(pat.expiresAt);
    if (isNaN(expiry.getTime()) || expiry < new Date()) {
      return NextResponse.json({ error: "Token expired" }, { status: 401 });
    }
  }

  // Check scope
  let scopes: string[];
  try {
    scopes = JSON.parse(pat.scopes);
  } catch {
    return NextResponse.json(
      { error: "Token has invalid scope data" },
      { status: 401 }
    );
  }
  if (requiredScope && !scopes.includes(requiredScope)) {
    return NextResponse.json(
      { error: "Insufficient scope" },
      { status: 403 }
    );
  }

  // Update last used (fire-and-forget)
  db.update(personalAccessTokens)
    .set({ lastUsedAt: new Date().toISOString() })
    .where(eq(personalAccessTokens.id, pat.id))
    .then(() => {})
    .catch(() => {});

  return null;
}

/**
 * Derive the required scope from a request's URL and method.
 * Returns the scope string or null if the route has no scope.
 */
export function scopeForRoute(pathname: string, method: string): string | null {
  const access = routeAccess(pathname, method);
  return access.kind === "scope" ? access.scope : null;
}

/**
 * Convenience: validate a request using automatic scope detection.
 */
export async function validateApiRequest(
  request: Request
): Promise<NextResponse | null> {
  const url = new URL(request.url);
  const scope = scopeForRoute(url.pathname, request.method);
  if (!scope) return null; // Route not in scope map, allow
  return validateRequest(request, scope);
}

/**
 * The scopes of the token that sent a request, for a route that shows only
 * the areas a token may read (the reminders and the calendar feed).
 *
 * - No Authorization header → { scopes: null }: a browser session or open
 *   mode, which may read every area. The gate has already checked it.
 * - A valid token → { scopes: [...] }
 * - An invalid token → { error }
 */
export async function requestScopes(
  request: Request
): Promise<{ scopes: string[] | null } | { error: NextResponse }> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader) return { scopes: null };
  const error = await validateBearer(authHeader, null);
  if (error) return { error };
  const hash = hashToken(authHeader.slice(7));
  const [pat] = await db
    .select({ scopes: personalAccessTokens.scopes })
    .from(personalAccessTokens)
    .where(eq(personalAccessTokens.tokenHash, hash))
    .limit(1);
  try {
    const scopes = JSON.parse(pat?.scopes ?? "[]");
    return { scopes: Array.isArray(scopes) ? scopes : [] };
  } catch {
    return { scopes: [] };
  }
}
