import path from "path";
import { corsHeaders, gate } from "@/lib/auth/gate";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { TOKEN_VERIFIED_HEADER } from "@/lib/auth/validate";
import { NextRequest } from "@/lib/http";
import { loadApiRoutes, matchRoute, type Route } from "./router";
import { serveWeb, webDir } from "./web";

// The request handler of the Tuis server: the API routes in src/app/api, with
// the access gate in front of them, and the web app for every other path.

export interface AppOptions {
  root: string;
  onError?: (error: unknown, request: Request) => void;
}

const METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);

function json(body: unknown, status: number, headers?: Record<string, string>) {
  return Response.json(body, { status, headers });
}

function cookieValue(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) {
      const raw = rest.join("=");
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }
  return undefined;
}

export async function createApp({ root, onError }: AppOptions) {
  const routes: Route[] = await loadApiRoutes(path.join(root, "src", "app"));
  const web = webDir(root);

  async function api(request: Request, pathname: string): Promise<Response> {
    const cors = corsHeaders(request.headers.get("origin"));
    if (request.method === "OPTIONS") {
      return new Response(null, { status: cors ? 204 : 403, headers: cors ?? {} });
    }

    // A calendar app cannot send a header, so the calendar feed also takes
    // the token from ?token=. No other route reads a token from the URL.
    if (pathname.endsWith("/calendar.ics") && !request.headers.get("authorization")) {
      const token = new URL(request.url).searchParams.get("token");
      if (token) {
        const headers = new Headers(request.headers);
        headers.set("authorization", `Bearer ${token}`);
        request = new Request(request, { headers });
      }
    }

    const result = await gate({
      method: request.method,
      pathname,
      authorization: request.headers.get("authorization"),
      sessionCookie: cookieValue(request.headers.get("cookie"), SESSION_COOKIE),
    });

    let response: Response;
    if (result.action === "respond") {
      response = result.response;
    } else {
      response = await route(request, pathname, result.verifiedScope);
    }

    if (cors) {
      // A response from Response.redirect() has immutable headers.
      try {
        for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
      } catch {
        response = new Response(response.body, response);
        for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
      }
    }
    return response;
  }

  async function route(request: Request, pathname: string, verifiedScope: string | null): Promise<Response> {
    const match = matchRoute(routes, pathname);
    if (!match) return json({ error: "Not found" }, 404);

    const method = request.method === "HEAD" ? "GET" : request.method;
    const mod = await match.route.load();
    const handler = METHODS.has(method) ? mod[method as keyof typeof mod] : undefined;
    if (!handler) {
      const allow = [...METHODS].filter((m) => mod[m as keyof typeof mod]).join(", ");
      return json({ error: "Method not allowed" }, 405, { allow });
    }

    // Only the gate may set the verified-scope header.
    const headers = new Headers(request.headers);
    headers.delete(TOKEN_VERIFIED_HEADER);
    if (verifiedScope) headers.set(TOKEN_VERIFIED_HEADER, verifiedScope);
    const nextRequest = new NextRequest(request, { headers });

    try {
      const response = await handler(nextRequest, { params: Promise.resolve(match.params) });
      return request.method === "HEAD" ? new Response(null, response) : response;
    } catch (error) {
      console.error(`${request.method} ${pathname} failed:`, error);
      onError?.(error, request);
      return json({ error: "Internal server error" }, 500);
    }
  }

  return {
    routes,
    async fetch(request: Request): Promise<Response> {
      const pathname = new URL(request.url).pathname;
      if (pathname === "/api" || pathname.startsWith("/api/")) {
        return api(request, pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname);
      }
      return serveWeb(request, web);
    },
  };
}
