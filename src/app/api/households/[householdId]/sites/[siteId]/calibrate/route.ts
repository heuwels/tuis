import { badBody, body, handle, ids, reply } from "@/lib/site/route-helpers";
import { calibrate } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

/** Body: { feature, lengthMm, side? }. Scales the features that are not measured. */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "calibrate the site", async () => {
    const { householdId, siteId } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    return reply(calibrate(householdId, siteId, b));
  });
}
