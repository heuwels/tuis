import { badBody, body, handle, ids, reply } from "@/lib/site/route-helpers";
import { clearBackdrop, setBackdrop } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

/** Body: { imageBase64?, x?, y?, mmPerPx?, rotation?, opacity? }. */
export async function PUT(request: Request, { params }: Ctx) {
  return handle(request, "set the photo", async () => {
    const { householdId, siteId } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    return reply(setBackdrop(householdId, siteId, b));
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return handle(request, "remove the photo", async () => {
    const { householdId, siteId } = await ids(params);
    return reply(clearBackdrop(householdId, siteId));
  });
}
