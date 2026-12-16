import { NextResponse } from "@/lib/http";
import { CALENDAR_SCOPES, OAUTH_STATE_COOKIE, newOAuthState, oauthClient, publicOrigin } from "@/lib/calendar/oauth";

export const dynamic = "force-dynamic";

/** Start the Google sign-in for the calendar connection. Browser only. */
export async function GET(request: Request) {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return NextResponse.json(
      { error: "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the server" },
      { status: 503 }
    );
  }
  const state = newOAuthState();
  const url = oauthClient(request).generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: CALENDAR_SCOPES,
    state,
  });
  const response = NextResponse.redirect(url);
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: publicOrigin(request).startsWith("https:"),
    path: "/api/auth",
    maxAge: 600,
  });
  return response;
}
