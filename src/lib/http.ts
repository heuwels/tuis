// The request and response types of the API route handlers.
//
// The handlers were written for Next.js. These classes keep the small part of
// the next/server API that they use, on top of the web standard Request and
// Response, so that the handlers run unchanged on the Bun server
// (src/server/index.ts) and in the unit tests.

export interface CookieOptions {
  httpOnly?: boolean;
  sameSite?: "lax" | "strict" | "none";
  secure?: boolean;
  path?: string;
  maxAge?: number;
  expires?: Date;
  domain?: string;
}

function parseCookies(header: string | null): Map<string, string> {
  const cookies = new Map<string, string>();
  if (!header) return cookies;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const raw = part.slice(index + 1).trim();
    if (!name || cookies.has(name)) continue;
    try {
      cookies.set(name, decodeURIComponent(raw));
    } catch {
      cookies.set(name, raw);
    }
  }
  return cookies;
}

function serializeCookie(name: string, value: string, options: CookieOptions = {}): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? "/"}`);
  if (options.maxAge !== undefined) {
    parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
    if (options.maxAge <= 0) parts.push("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
  }
  if (options.expires) parts.push(`Expires=${options.expires.toUTCString()}`);
  if (options.domain) parts.push(`Domain=${options.domain}`);
  if (options.httpOnly) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  if (options.sameSite) parts.push(`SameSite=${options.sameSite[0].toUpperCase()}${options.sameSite.slice(1)}`);
  return parts.join("; ");
}

class RequestCookies {
  private readonly values: Map<string, string>;
  constructor(header: string | null) {
    this.values = parseCookies(header);
  }
  get(name: string): { name: string; value: string } | undefined {
    const value = this.values.get(name);
    return value === undefined ? undefined : { name, value };
  }
  has(name: string): boolean {
    return this.values.has(name);
  }
}

type ResponseCookie = { name: string; value: string } & CookieOptions;

class ResponseCookies {
  private readonly values = new Map<string, ResponseCookie>();
  constructor(private readonly headers: Headers) {}
  set(name: string, value: string, options?: CookieOptions): this {
    this.values.set(name, { name, value, ...options });
    this.headers.append("Set-Cookie", serializeCookie(name, value, options));
    return this;
  }
  get(name: string): ResponseCookie | undefined {
    return this.values.get(name);
  }
}

type HeadersInitValue = ConstructorParameters<typeof Headers>[0];

/** A Request with the parsed URL and cookies. */
export class NextRequest extends Request {
  readonly nextUrl: URL;
  readonly cookies: RequestCookies;

  constructor(input: string | URL | Request, init?: RequestInit) {
    super(input instanceof URL ? input.toString() : (input as string), init);
    this.nextUrl = new URL(this.url);
    this.cookies = new RequestCookies(this.headers.get("cookie"));
  }
}

/** A Response with JSON and redirect helpers and settable cookies. */
export class NextResponse<Body = unknown> extends Response {
  readonly cookies: ResponseCookies;
  /** Only for the type of the body. */
  declare readonly __body?: Body;

  constructor(body?: ConstructorParameters<typeof Response>[0], init?: ResponseInit) {
    super(body, init);
    this.cookies = new ResponseCookies(this.headers);
  }

  static json<T>(body: T, init?: ResponseInit): NextResponse<T> {
    const headers = new Headers(init?.headers as HeadersInitValue);
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    return new NextResponse<T>(JSON.stringify(body), { ...init, headers });
  }

  static redirect(url: string | URL, init?: number | ResponseInit): NextResponse {
    const status = typeof init === "number" ? init : (init?.status ?? 307);
    const headers = new Headers(typeof init === "object" ? (init.headers as HeadersInitValue) : undefined);
    headers.set("location", String(url));
    return new NextResponse(null, { status, headers });
  }
}
