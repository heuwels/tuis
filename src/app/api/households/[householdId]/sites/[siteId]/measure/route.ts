import { badBody, body, handle, ids, reply } from "@/lib/site/route-helpers";
import { measure } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

/** Body: { from, to } (feature keys or [x, y] in mm), or { feature }. Reads only, so it is a POST with a read scope. */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "measure", async () => {
    const { householdId, siteId } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    return reply(measure(householdId, siteId, b));
  });
}
