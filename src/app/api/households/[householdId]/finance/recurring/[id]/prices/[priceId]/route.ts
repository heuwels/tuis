import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { db } from "@/lib/db";
import { recurringPrices } from "@/lib/db/schema";
import { findCost, parsePrice } from "@/lib/finance/recurring-store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ householdId: string; id: string; priceId: string }> };

/** The condition for a price of a cost in this household, or null. */
async function match(params: Context["params"]) {
  const { householdId, id, priceId } = await params;
  const cost = findCost(parseInt(householdId), parseInt(id));
  return cost ? and(eq(recurringPrices.id, parseInt(priceId)), eq(recurringPrices.costId, cost.id)) : null;
}
const notFound = () => NextResponse.json({ error: "Price not found" }, { status: 404 });

/** Only the fields in the body change. The due date of the cost stays. */
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const where = await match(params);
    if (!where || !db.select().from(recurringPrices).where(where).get()) return notFound();
    const parsed = parsePrice(await request.json(), false);
    if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
    if (Object.keys(parsed.fields).length > 0) db.update(recurringPrices).set(parsed.fields).where(where).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating price:", error);
    return NextResponse.json({ error: "Failed to update the price" }, { status: 500 });
  }
}

/** The due date of the cost stays. */
export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const where = await match(params);
    if (!where || !db.select().from(recurringPrices).where(where).get()) return notFound();
    db.delete(recurringPrices).where(where).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting price:", error);
    return NextResponse.json({ error: "Failed to delete the price" }, { status: 500 });
  }
}
