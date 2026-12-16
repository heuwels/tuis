import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { authPassword } from "@/lib/auth/session";
import { API_VERSION } from "@/lib/api-version";

export const dynamic = "force-dynamic";

/**
 * Public. The app calls this to check that a URL is a Tuis server, and to
 * learn how to sign in.
 */
export async function GET() {
  try {
    const firstUser = await db.select({ id: users.id }).from(users).limit(1);
    return NextResponse.json({
      name: "Tuis",
      apiVersion: API_VERSION,
      needsSetup: firstUser.length === 0,
      passwordRequired: authPassword() !== null,
    });
  } catch (error) {
    console.error("Error reading server info:", error);
    return NextResponse.json({ error: "Failed to read server info" }, { status: 500 });
  }
}
