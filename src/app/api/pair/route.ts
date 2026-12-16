import { NextResponse } from "next/server";
import { authPassword, checkPassword } from "@/lib/auth/session";
import { clientKey, credentialLimiter } from "@/lib/auth/rate-limit";
import { consumePairingCode, createDeviceToken, normaliseCode } from "@/lib/auth/pairing";

export const dynamic = "force-dynamic";

/**
 * Public. A device trades a pairing code (from the QR code in Settings) or
 * the server password for a device token.
 *
 * Body: { deviceName: string, code?: string, password?: string }
 * With no TUIS_PASSWORD the server is open to everyone on its network, so
 * any request gets a token.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const deviceName =
    typeof body?.deviceName === "string" && body.deviceName.trim()
      ? body.deviceName.trim().slice(0, 60)
      : "Device";

  const password = authPassword();
  if (password) {
    const key = clientKey(request);
    if (!credentialLimiter.allowed(key)) {
      return NextResponse.json(
        { error: "Too many attempts. Try again later." },
        { status: 429 }
      );
    }

    const code = normaliseCode(body?.code);
    const ok =
      (code !== null && (await consumePairingCode(code))) ||
      (body?.password !== undefined && checkPassword(body.password, password));

    if (!ok) {
      credentialLimiter.fail(key);
      return NextResponse.json(
        { error: "The code or password is not correct, or the code has expired" },
        { status: 401 }
      );
    }
  }

  try {
    const device = await createDeviceToken(deviceName);
    return NextResponse.json(device, { status: 201 });
  } catch (error) {
    console.error("Error pairing device:", error);
    return NextResponse.json({ error: "Failed to pair device" }, { status: 500 });
  }
}
