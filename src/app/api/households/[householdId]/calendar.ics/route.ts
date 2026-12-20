import { format } from "date-fns";
import { eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { households } from "@/lib/db/schema";
import { requestScopes } from "@/lib/auth/validate";
import { buildCalendar, householdEvents } from "@/lib/ics";

export const dynamic = "force-dynamic";

/**
 * GET /api/households/:householdId/calendar.ics[?token=tuis_...]
 *
 * The calendar feed: meals, meal prep steps, chores and house dates. A
 * calendar app cannot send a header, so the server also reads the token
 * from ?token= on this route (src/server/app.ts). The feed leaves out each
 * area that the token cannot read.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ householdId: string }> }
) {
  try {
    const auth = await requestScopes(request);
    if ("error" in auth) return auth.error;

    const householdId = parseInt((await params).householdId);
    const [household] = Number.isInteger(householdId)
      ? await db.select().from(households).where(eq(households.id, householdId)).limit(1)
      : [];
    if (!household) {
      return NextResponse.json({ error: "Household not found" }, { status: 404 });
    }

    const today = format(new Date(), "yyyy-MM-dd");
    const events = await householdEvents(householdId, today, auth.scopes);
    const body = buildCalendar(`Tuis: ${household.name}`, events);
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `inline; filename="tuis.ics"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error building the calendar feed:", error);
    return NextResponse.json({ error: "Failed to build the calendar feed" }, { status: 500 });
  }
}
