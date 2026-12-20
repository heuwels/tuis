import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { inventoryItems } from "@/lib/db/schema";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { getInventory, householdExists, listInventory, parseInventory } from "@/lib/inventory";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

/** ?q= searches the name, the category, the spot, the notes and the place. */
export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the inventory", async () => {
    const { householdId } = await ids(params);
    return NextResponse.json(listInventory(householdId, new URL(request.url).searchParams.get("q")));
  });
}

export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "add the item", async () => {
    const { householdId } = await ids(params);
    if (!householdExists(householdId)) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    const b = await body(request);
    if (!b) return badBody();
    const parsed = parseInventory(b, householdId, true);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const res = db
      .insert(inventoryItems)
      .values({ householdId, ...parsed.ok, name: parsed.ok.name! })
      .run() as unknown as { lastInsertRowid: number | bigint };
    return NextResponse.json(getInventory(householdId, Number(res.lastInsertRowid)), { status: 201 });
  });
}
