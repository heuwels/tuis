import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { db } from "@/lib/db";
import { recurringCosts } from "@/lib/db/schema";
import { checkLinks, costsOf, findCost, parseCost } from "@/lib/finance/recurring-store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ householdId: string; id: string }> };

async function find(params: Context["params"]) {
  const { householdId, id } = await params;
  return findCost(parseInt(householdId), parseInt(id));
}
const notFound = () => NextResponse.json({ error: "Recurring cost not found" }, { status: 404 });

export async function GET(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const cost = await find(params);
    return cost ? NextResponse.json(costsOf([cost])[0]) : notFound();
  } catch (error) {
    console.error("Error fetching recurring cost:", error);
    return NextResponse.json({ error: "Failed to fetch recurring cost" }, { status: 500 });
  }
}

/** Only the fields in the body change. */
export async function PUT(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const cost = await find(params);
    if (!cost) return notFound();
    const parsed = parseCost(await request.json(), false);
    if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
    const linkError = checkLinks(cost.householdId, parsed.fields);
    if (linkError) return NextResponse.json({ error: linkError }, { status: 400 });
    db.update(recurringCosts).set({ ...parsed.fields, updatedAt: new Date().toISOString() }).where(eq(recurringCosts.id, cost.id)).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error updating recurring cost:", error);
    return NextResponse.json({ error: "Failed to update recurring cost" }, { status: 500 });
  }
}

/** Delete the cost and all its prices. To keep the prices, set endedOn instead. */
export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const cost = await find(params);
    if (!cost) return notFound();
    db.delete(recurringCosts).where(eq(recurringCosts.id, cost.id)).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting recurring cost:", error);
    return NextResponse.json({ error: "Failed to delete recurring cost" }, { status: 500 });
  }
}
