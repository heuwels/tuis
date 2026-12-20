import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import type { Result } from "./store";

// The common parts of the site routes: the access check, the IDs and the
// errors. Every handler runs inside `handle`, so an exception is a 500.

export async function handle(
  request: Request,
  label: string,
  fn: () => Promise<Response> | Response
): Promise<Response> {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    return await fn();
  } catch (error) {
    console.error(`Error: ${label}:`, error);
    return NextResponse.json({ error: `Failed to ${label}` }, { status: 500 });
  }
}

export async function ids<P extends { householdId: string }>(
  params: Promise<P>
): Promise<Omit<P, "householdId" | "siteId"> & { householdId: number; siteId: number }> {
  const p = (await params) as P & { siteId?: string };
  return { ...p, householdId: parseInt(p.householdId), siteId: p.siteId ? parseInt(p.siteId) : NaN };
}

export async function body(request: Request): Promise<Record<string, unknown> | null> {
  const value = await request.json().catch(() => null);
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

export const badBody = () => NextResponse.json({ error: "Send a JSON object" }, { status: 400 });

export function reply<T>(result: Result<T>, status = 200): Response {
  if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status ?? 400 });
  return NextResponse.json(result.ok, { status });
}
