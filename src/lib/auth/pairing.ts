import { createHash, randomBytes, randomInt } from "crypto";
import { and, eq, gt, isNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { pairingCodes, personalAccessTokens } from "@/lib/db/schema";
import { ALL_SCOPES } from "./scopes";
import { hashToken } from "./validate";

// No 0/O, 1/I/L, so codes are easy to read aloud and type.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;

function hashCode(code: string): string {
  return createHash("sha256").update(`tuis-pair:${code}`).digest("hex");
}

/** Uppercase, drop spaces and dashes. */
export function normaliseCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.toUpperCase().replace(/[\s-]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!ALPHABET.includes(ch)) return null;
  return code;
}

export async function createPairingCode(now = new Date()) {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += ALPHABET[randomInt(ALPHABET.length)];
  const expiresAt = new Date(now.getTime() + PAIRING_CODE_TTL_MS).toISOString();

  await db.delete(pairingCodes).where(lt(pairingCodes.expiresAt, now.toISOString()));
  await db.insert(pairingCodes).values({ codeHash: hashCode(code), expiresAt });

  return { code, expiresAt };
}

/** Marks the code used. True only for the first claim of a live code. */
export async function consumePairingCode(code: string, now = new Date()): Promise<boolean> {
  const result = await db
    .update(pairingCodes)
    .set({ usedAt: now.toISOString() })
    .where(
      and(
        eq(pairingCodes.codeHash, hashCode(code)),
        isNull(pairingCodes.usedAt),
        gt(pairingCodes.expiresAt, now.toISOString())
      )
    );
  return result.changes === 1;
}

/** A full-access token for a paired device. Revoke it from Settings. */
export async function createDeviceToken(deviceName: string) {
  const name = `Device: ${deviceName}`;
  const token = `tuis_${randomBytes(32).toString("hex")}`;
  const result = await db.insert(personalAccessTokens).values({
    name,
    tokenHash: hashToken(token),
    scopes: JSON.stringify(ALL_SCOPES),
    expiresAt: null,
  });
  return { id: Number(result.lastInsertRowid), name, token, scopes: ALL_SCOPES };
}
