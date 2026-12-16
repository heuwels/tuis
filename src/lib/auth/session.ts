import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * Optional password protection.
 *
 * When TUIS_PASSWORD is set, every API route except the public ones needs
 * either a device token (Authorization: Bearer) or a browser session cookie.
 * The cookie is an HMAC-signed expiry, keyed from the password, so changing
 * the password signs everyone out. No session table is needed.
 */

export const SESSION_COOKIE = "tuis_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

export function authPassword(): string | null {
  const password = process.env.TUIS_PASSWORD;
  return password ? password : null;
}

function sessionKey(password: string): Buffer {
  return createHash("sha256").update(`tuis-session:${password}`).digest();
}

function sign(payload: string, password: string): string {
  return createHmac("sha256", sessionKey(password)).update(payload).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}

export function createSessionValue(password: string, now = Date.now()): string {
  const expires = now + SESSION_MAX_AGE_SECONDS * 1000;
  const payload = `v1.${expires}`;
  return `${payload}.${sign(payload, password)}`;
}

export function verifySessionValue(
  value: string | undefined | null,
  password: string,
  now = Date.now()
): boolean {
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return false;
  const expires = Number(parts[1]);
  if (!Number.isFinite(expires) || expires <= now) return false;
  return safeEqual(parts[2], sign(`v1.${parts[1]}`, password));
}

export function checkPassword(input: unknown, password: string): boolean {
  return typeof input === "string" && safeEqual(input, password);
}

export function sessionCookieOptions(request: Request) {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const secure = forwardedProto
    ? forwardedProto.split(",")[0].trim() === "https"
    : new URL(request.url).protocol === "https:";
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure,
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}
