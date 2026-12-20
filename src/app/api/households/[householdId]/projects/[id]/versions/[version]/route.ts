import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { projectVersion } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string; version: string }> };

/** One push of the plan, as Claude sent it. */
export async function GET(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const p = await params;
    const result = projectVersion(parseInt(p.householdId), parseInt(p.id), parseInt(p.version));
    if (result === null) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    if (result === undefined) return NextResponse.json({ error: "Version not found" }, { status: 404 });
    return NextResponse.json(result);
  } catch (error) {
    console.error("Error fetching project version:", error);
    return NextResponse.json({ error: "Failed to fetch the version" }, { status: 500 });
  }
}
