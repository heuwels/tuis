import { NextResponse } from "@/lib/http";
import { requestScopes } from "@/lib/auth/validate";
import { handle, ids, reply } from "@/lib/site/route-helpers";
import { applyProposal } from "@/lib/site/store";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string }> };

/** Put the changes of the project into its site plan. A token also needs sites:write. */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "change the site plan", async () => {
    const auth = await requestScopes(request);
    if ("error" in auth) return auth.error;
    if (auth.scopes && !auth.scopes.includes("sites:write")) {
      return NextResponse.json({ error: "Insufficient scope. Required: sites:write" }, { status: 403 });
    }
    const { householdId, id } = await ids(params);
    return reply(applyProposal(householdId, parseInt(id)));
  });
}
