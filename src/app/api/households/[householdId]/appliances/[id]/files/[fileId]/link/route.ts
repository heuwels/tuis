import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { appliances } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";
import { validateApiRequest } from "@/lib/auth/validate";
import { findFile, makeLink } from "@/lib/files";

export const dynamic = "force-dynamic";

/** Make a link that opens the file in a browser for a few minutes. */
export async function GET(request: Request, { params }: { params: Promise<{ householdId: string; id: string; fileId: string }> }) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { householdId, id, fileId } = await params;
    const [appliance] = await db
      .select({ id: appliances.id })
      .from(appliances)
      .where(and(eq(appliances.id, parseInt(id)), eq(appliances.householdId, parseInt(householdId))));
    const file = appliance ? await findFile("appliance", appliance.id, parseInt(fileId)) : null;
    if (!file) return NextResponse.json({ error: "File not found" }, { status: 404 });
    return NextResponse.json({ url: makeLink(file) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Error making a file link:", error);
    return NextResponse.json({ error: "Failed to open the file" }, { status: 500 });
  }
}
