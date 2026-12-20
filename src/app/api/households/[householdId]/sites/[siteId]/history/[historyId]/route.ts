import { handle, ids, reply } from "@/lib/site/route-helpers";
import { restoreHistory } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string; historyId: string }> };

/** Undo: put the site back as it was in this copy. The current site is kept first. */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "restore the site", async () => {
    const { householdId, siteId, historyId } = await ids(params);
    return reply(restoreHistory(householdId, siteId, parseInt(historyId)));
  });
}
