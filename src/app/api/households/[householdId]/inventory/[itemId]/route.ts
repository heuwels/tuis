import { and, eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { inventoryItems } from "@/lib/db/schema";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { getInventory, parseInventory } from "@/lib/inventory";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; itemId: string }> };

const notFound = () => NextResponse.json({ error: "Item not found" }, { status: 404 });

export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the item", async () => {
    const { householdId, itemId } = await ids(params);
    const item = getInventory(householdId, parseInt(itemId));
    return item ? NextResponse.json(item) : notFound();
  });
}

/** Only the fields in the body change. */
export async function PATCH(request: Request, { params }: Ctx) {
  return handle(request, "change the item", async () => {
    const { householdId, itemId } = await ids(params);
    const id = parseInt(itemId);
    if (!getInventory(householdId, id)) return notFound();
    const b = await body(request);
    if (!b) return badBody();
    const parsed = parseInventory(b, householdId, false);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    db.update(inventoryItems)
      .set({ ...parsed.ok, updatedAt: new Date().toISOString() })
      .where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId)))
      .run();
    return NextResponse.json(getInventory(householdId, id));
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return handle(request, "delete the item", async () => {
    const { householdId, itemId } = await ids(params);
    const id = parseInt(itemId);
    if (!getInventory(householdId, id)) return notFound();
    db.delete(inventoryItems).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId))).run();
    return NextResponse.json({ success: true });
  });
}
