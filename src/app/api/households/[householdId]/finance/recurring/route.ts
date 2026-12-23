import { NextRequest, NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { checkLinks, createCost, listCosts, parseCost, parsePrice } from "@/lib/finance/recurring-store";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ householdId: string }> };

/** The recurring costs with their prices and figures, by due date. */
export async function GET(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    return NextResponse.json(listCosts(parseInt((await params).householdId)));
  } catch (error) {
    console.error("Error fetching recurring costs:", error);
    return NextResponse.json({ error: "Failed to fetch recurring costs" }, { status: 500 });
  }
}

/** The body has the fields of the cost, its current `amount`, and optionally `since`, the date of that price. */
export async function POST(request: NextRequest, { params }: Context) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const householdId = parseInt((await params).householdId);
    const body = await request.json();

    const cost = parseCost(body, true);
    if ("error" in cost) return NextResponse.json(cost, { status: 400 });
    const price = parsePrice({ amount: body.amount ?? null, date: body.since }, false);
    if ("error" in price) return NextResponse.json(price, { status: 400 });
    const linkError = checkLinks(householdId, cost.fields);
    if (linkError) return NextResponse.json({ error: linkError }, { status: 400 });

    const id = createCost(householdId, cost.fields, price.fields.amount!, price.fields.date);
    return NextResponse.json({ success: true, id }, { status: 201 });
  } catch (error) {
    console.error("Error creating recurring cost:", error);
    return NextResponse.json({ error: "Failed to create recurring cost" }, { status: 500 });
  }
}
