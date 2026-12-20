import { NextResponse } from "@/lib/http";
import { handle, ids } from "@/lib/site/route-helpers";
import { listHistory } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

/** The copies of the site before each change, newest first. */
export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the history", async () => {
    const { householdId, siteId } = await ids(params);
    const list = listHistory(householdId, siteId);
    return list ? NextResponse.json(list) : NextResponse.json({ error: "Site not found" }, { status: 404 });
  });
}
