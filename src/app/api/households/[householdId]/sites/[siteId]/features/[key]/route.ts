import { NextResponse } from "@/lib/http";
import { badBody, body, handle, ids, reply } from "@/lib/site/route-helpers";
import { deleteFeatures, patchFeature } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string; key: string }> };

/** A change from the app: { name?, notes?, accuracy?, move? }. `move` is [dx, dy] in mm. The shape is Claude's to change. */
export async function PATCH(request: Request, { params }: Ctx) {
  return handle(request, "change the feature", async () => {
    const { householdId, siteId, key } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    return reply(patchFeature(householdId, siteId, key, b));
  });
}

/** Delete a feature. ?withDependents=1 also deletes its children and openings. */
export async function DELETE(request: Request, { params }: Ctx) {
  return handle(request, "delete the feature", async () => {
    const { householdId, siteId, key } = await ids(params);
    const withDependents = new URL(request.url).searchParams.get("withDependents") === "1";
    const r = deleteFeatures(householdId, siteId, [key], withDependents);
    return "error" in r ? NextResponse.json({ error: r.error }, { status: r.status ?? 400 }) : NextResponse.json(r.ok);
  });
}
