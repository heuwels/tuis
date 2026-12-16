import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  authPassword,
  checkPassword,
  createSessionValue,
  sessionCookieOptions,
  verifySessionValue,
} from "@/lib/auth/session";
import { clientKey, credentialLimiter } from "@/lib/auth/rate-limit";

export const dynamic = "force-dynamic";

/** Browser sign-in for servers with TUIS_PASSWORD set. Public route. */
export async function GET(request: NextRequest) {
  const password = authPassword();
  const value = request.cookies.get(SESSION_COOKIE)?.value;
  return NextResponse.json({
    passwordRequired: password !== null,
    signedIn: password === null || verifySessionValue(value, password),
  });
}

export async function POST(request: Request) {
  const password = authPassword();
  if (!password) {
    return NextResponse.json({ error: "This server has no password" }, { status: 400 });
  }

  const key = clientKey(request);
  if (!credentialLimiter.allowed(key)) {
    return NextResponse.json(
      { error: "Too many attempts. Try again later." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => ({}));
  if (!checkPassword(body?.password, password)) {
    credentialLimiter.fail(key);
    return NextResponse.json({ error: "Incorrect password" }, { status: 401 });
  }

  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, createSessionValue(password), sessionCookieOptions(request));
  return response;
}

export async function DELETE(request: Request) {
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(request), maxAge: 0 });
  return response;
}
