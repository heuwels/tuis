import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { db } from "@/lib/db";
import { recurringCosts, recurringPrices } from "@/lib/db/schema";
import { dueAfter } from "@/lib/finance/recurring";
import { findCost, parsePrice } from "@/lib/finance/recurring-store";

export const dynamic = "force-dynamic";

/**
 * Add a price: { date, amount, provider?, outcome?, notes?, renew? }.
 * With renew, the cost is paid until its next due date, so that date moves on.
 * It also makes the provider of the price the provider of the cost. Leave renew out for
 * an old price, or for a price rise in the middle of a period.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ householdId: string; id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const { householdId, id } = await params;
    const cost = findCost(parseInt(householdId), parseInt(id));
    if (!cost) return NextResponse.json({ error: "Recurring cost not found" }, { status: 404 });

    const body = await request.json();
    const parsed = parsePrice(body, true);
    if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
    if (body.renew !== undefined && typeof body.renew !== "boolean") {
      return NextResponse.json({ error: "renew must be true or false" }, { status: 400 });
    }
    const { date, amount, outcome = null, notes = null } = parsed.fields;
    const provider = parsed.fields.provider ?? cost.provider;

    const result = db.transaction((tx) => {
      const { id: priceId } = tx.insert(recurringPrices).values({ costId: cost.id, date: date!, amount: amount!, provider, outcome, notes }).returning({ id: recurringPrices.id }).get();
      const nextDue = body.renew ? dueAfter(cost.nextDue, cost, date!) : cost.nextDue;
      if (body.renew) tx.update(recurringCosts).set({ nextDue, provider, updatedAt: new Date().toISOString() }).where(eq(recurringCosts.id, cost.id)).run();
      return { id: priceId, nextDue };
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (error) {
    console.error("Error adding price:", error);
    return NextResponse.json({ error: "Failed to add the price" }, { status: 500 });
  }
}
