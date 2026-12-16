import { NextRequest, NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { googleCalendarSettings } from "@/lib/db/schema";
import { OAUTH_STATE_COOKIE, oauthClient, publicOrigin } from "@/lib/calendar/oauth";

export const dynamic = "force-dynamic";

function back(request: Request, result: string) {
  const response = NextResponse.redirect(`${publicOrigin(request)}/settings/calendar?google=${result}`);
  response.cookies.set(OAUTH_STATE_COOKIE, "", { path: "/api/auth", maxAge: 0 });
  return response;
}

/** Google sends the browser here after sign-in. Store the tokens of the calendar connection. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expected = request.cookies.get(OAUTH_STATE_COOKIE)?.value;
  if (!code || !state || !expected || state !== expected) {
    return back(request, "error");
  }

  try {
    const client = oauthClient(request);
    const { tokens } = await client.getToken(code);
    if (!tokens.access_token || !tokens.refresh_token || !tokens.id_token) {
      return back(request, "error");
    }
    const ticket = await client.verifyIdToken({
      idToken: tokens.id_token,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
    const email = ticket.getPayload()?.email;
    if (!email) return back(request, "error");

    // One connection for the server: replace any connection that exists.
    db.transaction((tx) => {
      tx.delete(googleCalendarSettings).run();
      tx.insert(googleCalendarSettings)
        .values({
          accessToken: tokens.access_token!,
          refreshToken: tokens.refresh_token!,
          tokenExpiry: new Date(tokens.expiry_date ?? Date.now() + 3600 * 1000).toISOString(),
          connectedEmail: email,
          syncEnabled: true,
        })
        .run();
    });
    return back(request, "connected");
  } catch (error) {
    console.error("Google sign-in failed:", error);
    return back(request, "error");
  }
}
