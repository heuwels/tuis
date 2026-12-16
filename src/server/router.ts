import path from "path";

// File-based routing for the API, with the same rules as the Next.js App
// Router that the handlers were written for:
//   src/app/api/tasks/[id]/route.ts      ->  /api/tasks/:id
//   src/app/api/uploads/[...path]/route.ts -> /api/uploads/* (one or more parts)
// A static part wins over a dynamic part, and a dynamic part wins over a
// catch-all part.

export type Params = Record<string, string | string[]>;
export type Handler = (request: Request, context: { params: Promise<Params> }) => Response | Promise<Response>;
export type RouteModule = Partial<Record<"GET" | "POST" | "PUT" | "PATCH" | "DELETE", Handler>>;

type Segment = { kind: "static"; value: string } | { kind: "param"; name: string } | { kind: "catchAll"; name: string };

export interface Route {
  file: string;
  pattern: string;
  segments: Segment[];
  load: () => Promise<RouteModule>;
}

function parseSegment(part: string): Segment {
  const catchAll = /^\[\.\.\.(\w+)\]$/.exec(part);
  if (catchAll) return { kind: "catchAll", name: catchAll[1] };
  const param = /^\[(\w+)\]$/.exec(part);
  if (param) return { kind: "param", name: param[1] };
  return { kind: "static", value: part };
}

const RANK = { static: 0, param: 1, catchAll: 2 } as const;

function compareRoutes(a: Route, b: Route): number {
  const length = Math.max(a.segments.length, b.segments.length);
  for (let i = 0; i < length; i++) {
    const x = a.segments[i];
    const y = b.segments[i];
    if (!x) return -1;
    if (!y) return 1;
    const diff = RANK[x.kind] - RANK[y.kind];
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Make the route table from paths such as "api/tasks/[id]/route.ts" (relative to src/app). */
export function buildRoutes(files: string[], load: (file: string) => Promise<RouteModule>): Route[] {
  return files
    .map((file) => {
      const parts = file.split(/[\\/]/).slice(0, -1);
      return {
        file,
        pattern: `/${parts.join("/")}`,
        segments: parts.map(parseSegment),
        load: () => load(file),
      };
    })
    .sort(compareRoutes);
}

function matchOne(route: Route, parts: string[]): Params | null {
  const params: Params = {};
  for (let i = 0; i < route.segments.length; i++) {
    const segment = route.segments[i];
    if (segment.kind === "catchAll") {
      const rest = parts.slice(i);
      if (rest.length === 0) return null;
      params[segment.name] = rest;
      return params;
    }
    const part = parts[i];
    if (part === undefined) return null;
    if (segment.kind === "static") {
      if (segment.value !== part) return null;
    } else {
      params[segment.name] = part;
    }
  }
  return parts.length === route.segments.length ? params : null;
}

/** Find the route for a path. The params are decoded. */
export function matchRoute(routes: Route[], pathname: string): { route: Route; params: Params } | null {
  let parts: string[];
  try {
    parts = pathname.split("/").filter(Boolean).map((p) => decodeURIComponent(p));
  } catch {
    return null;
  }
  for (const route of routes) {
    const params = matchOne(route, parts);
    if (params) return { route, params };
  }
  return null;
}

/** Find every route.ts under src/app/api. */
export async function loadApiRoutes(appDir: string): Promise<Route[]> {
  const glob = new Bun.Glob("api/**/route.ts");
  const files: string[] = [];
  for await (const file of glob.scan({ cwd: appDir })) {
    if (!file.includes("__tests__")) files.push(file);
  }
  const cache = new Map<string, Promise<RouteModule>>();
  return buildRoutes(files, (file) => {
    let mod = cache.get(file);
    if (!mod) {
      mod = import(path.join(appDir, file)) as Promise<RouteModule>;
      cache.set(file, mod);
    }
    return mod;
  });
}
