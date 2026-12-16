import { randomBytes } from "crypto";
import { google } from "googleapis";

// Google sign-in for the Google Calendar connection. It replaces next-auth.
// The callback address is the same as next-auth used, so the OAuth client in
// the Google Cloud console needs no change:
//   <server address>/api/auth/callback/google

export const OAUTH_STATE_COOKIE = "tuis_google_state";
export const CALENDAR_SCOPES = [
  "openid",
  "email",
  "profile",
  "https://www.googleapis.com/auth/calendar",
];

/** The public address of the server, from AUTH_URL or NEXTAUTH_URL, else from the request. */
export function publicOrigin(request: Request): string {
  const configured = process.env.AUTH_URL || process.env.NEXTAUTH_URL;
  if (configured) return new URL(configured).origin;
  const url = new URL(request.url);
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  const host = request.headers.get("x-forwarded-host")?.split(",")[0].trim() || request.headers.get("host");
  return `${proto || url.protocol.replace(":", "")}://${host || url.host}`;
}

export function oauthClient(request: Request) {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    `${publicOrigin(request)}/api/auth/callback/google`
  );
}

export function newOAuthState(): string {
  return randomBytes(24).toString("base64url");
}
