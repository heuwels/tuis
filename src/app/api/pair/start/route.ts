import { NextResponse } from "next/server";
import { createPairingCode } from "@/lib/auth/pairing";

export const dynamic = "force-dynamic";

/**
 * Browser only (see routeAccess). Makes a one-time code for the QR code in
 * Settings. The code works once, for 10 minutes.
 */
export async function POST() {
  try {
    return NextResponse.json(await createPairingCode(), { status: 201 });
  } catch (error) {
    console.error("Error creating pairing code:", error);
    return NextResponse.json({ error: "Failed to create pairing code" }, { status: 500 });
  }
}
