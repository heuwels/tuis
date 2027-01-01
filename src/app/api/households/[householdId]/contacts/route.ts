import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { contacts } from "@/lib/db/schema";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { getContact, listContacts, parseContact, toRow } from "@/lib/contacts";
import { householdExists } from "@/lib/inventory";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the contacts", async () => {
    const { householdId } = await ids(params);
    return NextResponse.json(listContacts(householdId));
  });
}

export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "add the contact", async () => {
    const { householdId } = await ids(params);
    if (!householdExists(householdId)) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    const b = await body(request);
    if (!b) return badBody();
    const parsed = parseContact(b);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const now = new Date().toISOString();
    const res = db
      .insert(contacts)
      .values({ householdId, ...toRow(parsed.ok), createdAt: now, updatedAt: now })
      .run() as unknown as { lastInsertRowid: number | bigint };
    return NextResponse.json(getContact(householdId, Number(res.lastInsertRowid)), { status: 201 });
  });
}
