export const SCOPE_GROUPS = {
  tasks: { label: "Tasks", scopes: ["tasks:read", "tasks:write"] },
  shopping: { label: "Shopping", scopes: ["shopping:read", "shopping:write"] },
  meals: { label: "Meals", scopes: ["meals:read", "meals:write"] },
  recipes: { label: "Recipes", scopes: ["recipes:read", "recipes:write"] },
  vehicles: { label: "Vehicles", scopes: ["vehicles:read", "vehicles:write"] },
  vendors: { label: "Vendors", scopes: ["vendors:read", "vendors:write"] },
  quotes: { label: "Quotes", scopes: ["quotes:read", "quotes:write"] },
  appliances: {
    label: "Appliances",
    scopes: ["appliances:read", "appliances:write"],
  },
  activities: {
    label: "Activities",
    scopes: ["activities:read", "activities:write"],
  },
  finance: { label: "Finance", scopes: ["finance:read", "finance:write"] },
  projects: { label: "Projects", scopes: ["projects:read", "projects:write"] },
  sites: { label: "Site plan", scopes: ["sites:read", "sites:write"] },
  inventory: { label: "Inventory", scopes: ["inventory:read", "inventory:write"] },
  contacts: { label: "Contacts", scopes: ["contacts:read", "contacts:write"] },
  users: { label: "Users", scopes: ["users:read", "users:write"] },
  stats: { label: "Stats", scopes: ["stats:read"] },
} as const;

export type Scope = (typeof ALL_SCOPES)[number];

export const ALL_SCOPES = Object.values(SCOPE_GROUPS).flatMap(
  (g) => g.scopes
) as string[];

// Map API route prefixes to required scopes
export const ROUTE_SCOPE_MAP: Record<string, { read: string; write: string }> =
  {
    "/api/tasks": { read: "tasks:read", write: "tasks:write" },
    "/api/shopping": { read: "shopping:read", write: "shopping:write" },
    "/api/meals": { read: "meals:read", write: "meals:write" },
    "/api/recipes": { read: "recipes:read", write: "recipes:write" },
    "/api/vehicles": { read: "vehicles:read", write: "vehicles:write" },
    "/api/vendors": { read: "vendors:read", write: "vendors:write" },
    "/api/quotes": { read: "quotes:read", write: "quotes:write" },
    "/api/appliances": {
      read: "appliances:read",
      write: "appliances:write",
    },
    "/api/together": { read: "activities:read", write: "activities:write" },
    "/api/users": { read: "users:read", write: "users:write" },
    "/api/stats": { read: "stats:read", write: "stats:read" },  // read-only resource
    "/api/finance": { read: "finance:read", write: "finance:write" },
  };

// ─── Route access ────────────────────────────────────────────────────────────

/**
 * How a route may be reached.
 *
 * - public:       no credentials needed, even when a password is set
 * - scope:        a token needs this scope; a browser session is enough
 * - any-token:    any valid token; a browser session is enough
 * - browser-only: tokens are refused; a browser session (or open mode) only
 */
export type RouteAccess =
  | { kind: "public" }
  | { kind: "scope"; scope: string }
  | { kind: "any-token" }
  | { kind: "browser-only" };

const PUBLIC_ROUTES = ["/api/info", "/api/session", "/api/pair"];

const ANY_TOKEN_PREFIXES = ["/api/mcp", "/api/uploads"];

// Household-scoped sub-resources: /api/households/:id/<area>/...
const HOUSEHOLD_AREA_SCOPES: Record<string, { read: string; write: string }> = {
  tasks: ROUTE_SCOPE_MAP["/api/tasks"],
  stats: ROUTE_SCOPE_MAP["/api/stats"],
  vendors: ROUTE_SCOPE_MAP["/api/vendors"],
  appliances: ROUTE_SCOPE_MAP["/api/appliances"],
  quotes: ROUTE_SCOPE_MAP["/api/quotes"],
  finance: ROUTE_SCOPE_MAP["/api/finance"],
  members: ROUTE_SCOPE_MAP["/api/users"],
  projects: { read: "projects:read", write: "projects:write" },
  sites: { read: "sites:read", write: "sites:write" },
  inventory: { read: "inventory:read", write: "inventory:write" },
  contacts: { read: "contacts:read", write: "contacts:write" },
};

const HOUSEHOLD_MIXED_AREAS = ["reminders", "calendar.ics"];

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function pick(scopes: { read: string; write: string }, method: string) {
  return method === "GET" || method === "HEAD" ? scopes.read : scopes.write;
}

export function routeAccess(pathname: string, method: string): RouteAccess {
  if (PUBLIC_ROUTES.includes(pathname)) return { kind: "public" };
  // The random code in the address is the permission. See src/lib/files.ts.
  if (pathname.startsWith("/api/files/")) return { kind: "public" };

  if (ANY_TOKEN_PREFIXES.some((p) => matchesPrefix(pathname, p))) {
    return { kind: "any-token" };
  }

  const household = pathname.match(/^\/api\/households(?:\/([^/]+)(?:\/([^/]+))?)?/);
  if (household) {
    const area = household[2];
    if (!area) return { kind: "scope", scope: pick(ROUTE_SCOPE_MAP["/api/users"], method) };
    // The reminders and the calendar feed mix several areas. Any token may
    // ask: the route leaves out each area that the token cannot read.
    if (HOUSEHOLD_MIXED_AREAS.includes(area)) {
      return method === "GET" || method === "HEAD" ? { kind: "any-token" } : { kind: "browser-only" };
    }
    // Measuring reads the site. It is a POST only because it has a body.
    if (area === "sites" && method === "POST" && /^\/api\/households\/[^/]+\/sites\/[^/]+\/measure$/.test(pathname)) {
      return { kind: "scope", scope: "sites:read" };
    }
    const scopes = HOUSEHOLD_AREA_SCOPES[area];
    return scopes ? { kind: "scope", scope: pick(scopes, method) } : { kind: "browser-only" };
  }

  if (matchesPrefix(pathname, "/api/setup")) {
    return { kind: "scope", scope: pick(ROUTE_SCOPE_MAP["/api/users"], method) };
  }

  for (const [prefix, scopes] of Object.entries(ROUTE_SCOPE_MAP)) {
    if (matchesPrefix(pathname, prefix)) {
      return { kind: "scope", scope: pick(scopes, method) };
    }
  }

  // Tokens, pairing codes, Google Calendar, and anything new.
  return { kind: "browser-only" };
}
