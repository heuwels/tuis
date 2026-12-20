import { NextResponse } from "@/lib/http";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { createSite, listSites, parseSiteFields, siteDetail } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  return handle(request, "fetch the sites", async () => NextResponse.json(listSites((await ids(params)).householdId)));
}

/** Create a site: { name, northDeg?, propertyId? }. */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "create the site", async () => {
    const { householdId } = await ids(params);
    const b = await body(request);
    if (!b) return badBody();
    const fields = parseSiteFields(b, true);
    if ("error" in fields) return NextResponse.json({ error: fields.error }, { status: 400 });
    const id = createSite(householdId, fields.ok);
    if (id === null) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    return NextResponse.json(siteDetail(householdId, id), { status: 201 });
  });
}
