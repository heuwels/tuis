import { eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { sites } from "@/lib/db/schema";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { deleteFeatures, findSite, parseFeatures, parseSiteFields, putFeatures, siteDetail } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; siteId: string }> };

const notFound = () => NextResponse.json({ error: "Site not found" }, { status: 404 });

export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the site", async () => {
    const { householdId, siteId } = await ids(params);
    const site = siteDetail(householdId, siteId);
    return site ? NextResponse.json(site) : notFound();
  });
}

/**
 * Change the site. Body: { name?, northDeg?, propertyId?, features?, remove?, reason? }.
 * `features` adds or replaces features by key. `remove` deletes features by
 * key, with the features that need them. The server keeps a copy first.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  return handle(request, "change the site", async () => {
    const { householdId, siteId } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    if (!findSite(householdId, siteId)) return notFound();
    const fields = parseSiteFields(b, false);
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });
    const reason = typeof b.reason === "string" && b.reason.trim() ? b.reason.trim() : "Change from the API";
    let features = null;
    if (b.features !== undefined) {
      features = parseFeatures(b.features);
      if ("error" in features) return NextResponse.json({ error: features.error }, { status: 400 });
    }
    const out: Record<string, unknown> = {};
    if (Array.isArray(b.remove) && b.remove.length) {
      const r = deleteFeatures(householdId, siteId, b.remove as string[], true);
      if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status ?? 400 });
      out.deleted = r.ok.deleted;
    }
    if (features) {
      const r = putFeatures(householdId, siteId, features, reason);
      if ("error" in r) return NextResponse.json({ error: r.error, ...out }, { status: r.status ?? 400 });
      Object.assign(out, r.ok);
    }
    if (Object.keys(fields.ok).length) {
      db.update(sites).set({ ...fields.ok, updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
    }
    return NextResponse.json({ ...out, site: siteDetail(householdId, siteId) });
  });
}

export async function DELETE(request: Request, { params }: Ctx) {
  return handle(request, "delete the site", async () => {
    const { householdId, siteId } = await ids(params);
    if (!findSite(householdId, siteId)) return notFound();
    db.delete(sites).where(eq(sites.id, siteId)).run();
    return NextResponse.json({ success: true });
  });
}
