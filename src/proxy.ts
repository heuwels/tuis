import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { corsHeaders, gate } from "@/lib/auth/gate";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { TOKEN_VERIFIED_HEADER } from "@/lib/auth/validate";

/**
 * Access control for the whole app. See src/lib/auth/gate.ts.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const cors = isApi ? corsHeaders(request.headers.get("origin")) : null;

  if (isApi && request.method === "OPTIONS") {
    return new NextResponse(null, { status: cors ? 204 : 403, headers: cors ?? {} });
  }

  const result = await gate({
    method: request.method,
    pathname,
    authorization: request.headers.get("authorization"),
    sessionCookie: request.cookies.get(SESSION_COOKIE)?.value,
  });

  if (result.action === "login") {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }

  let response: NextResponse;
  if (result.action === "respond") {
    response = result.response;
  } else {
    const headers = new Headers(request.headers);
    headers.delete(TOKEN_VERIFIED_HEADER);
    if (result.verifiedScope) headers.set(TOKEN_VERIFIED_HEADER, result.verifiedScope);
    response = NextResponse.next({ request: { headers } });
  }

  if (cors) {
    for (const [key, value] of Object.entries(cors)) response.headers.set(key, value);
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.json|sw.js).*)",
  ],
};
