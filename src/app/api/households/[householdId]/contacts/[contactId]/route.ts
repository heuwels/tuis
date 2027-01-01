import { and, eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { contacts } from "@/lib/db/schema";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { getContact, parseContact, toRow } from "@/lib/contacts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; contactId: string }> };

const notFound = () => NextResponse.json({ error: "Contact not found" }, { status: 404 });

export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the contact", async () => {
    const { householdId, contactId } = await ids(params);
    const contact = getContact(householdId, parseInt(contactId));
    return contact ? NextResponse.json(contact) : notFound();
  });
}

/** Only the fields in the body change. */
export async function PATCH(request: Request, { params }: Ctx) {
  return handle(request, "change the contact", async () => {
    const { householdId, contactId } = await ids(params);
    const current = getContact(householdId, parseInt(contactId));
    if (!current) return notFound();
    const b = await body(request);
    if (!b) return badBody();
    const parsed = parseContact(b, current);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    db.update(contacts)
      .set({ ...toRow(parsed.ok), updatedAt: new Date().toISOString() })
      .where(and(eq(contacts.id, current.id), eq(contacts.householdId, householdId)))
      .run();
    return NextResponse.json(getContact(householdId, current.id));
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return handle(request, "delete the contact", async () => {
    const { householdId, contactId } = await ids(params);
    const current = getContact(householdId, parseInt(contactId));
    if (!current) return notFound();
    db.delete(contacts).where(and(eq(contacts.id, current.id), eq(contacts.householdId, householdId))).run();
    return NextResponse.json({ success: true });
  });
}
