import { format } from "date-fns";
import { NextResponse } from "@/lib/http";
import { requestScopes } from "@/lib/auth/validate";
import { isDate, MAX_DAYS, upcoming } from "@/lib/reminders";

export const dynamic = "force-dynamic";

/**
 * GET /api/households/:householdId/reminders?from=YYYY-MM-DD&days=14
 *
 * The meal prep steps, the chores and the house dates that the app turns
 * into notifications. `from` is the date on the device (default: the date
 * on the server). `days` is 1 to 60 (default 14). An area that the token
 * cannot read is null.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ householdId: string }> }
) {
  try {
    const auth = await requestScopes(request);
    if ("error" in auth) return auth.error;

    const householdId = parseInt((await params).householdId);
    if (!Number.isInteger(householdId)) {
      return NextResponse.json({ error: "Invalid household" }, { status: 400 });
    }

    const url = new URL(request.url);
    const from = url.searchParams.get("from") ?? format(new Date(), "yyyy-MM-dd");
    if (!isDate(from)) {
      return NextResponse.json({ error: "from must be a date (YYYY-MM-DD)" }, { status: 400 });
    }
    const days = Number(url.searchParams.get("days") ?? 14);
    if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) {
      return NextResponse.json({ error: `days must be from 1 to ${MAX_DAYS}` }, { status: 400 });
    }

    return NextResponse.json(await upcoming({ householdId, from, days, scopes: auth.scopes }));
  } catch (error) {
    console.error("Error fetching reminders:", error);
    return NextResponse.json({ error: "Failed to fetch reminders" }, { status: 500 });
  }
}
