import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { applyPush, listProjects, parsePush } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

export async function GET(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const householdId = parseInt((await params).householdId);
    return NextResponse.json(listProjects(householdId));
  } catch (error) {
    console.error("Error fetching projects:", error);
    return NextResponse.json({ error: "Failed to fetch projects" }, { status: 500 });
  }
}

/** Create a project. The body is a full plan, or only a title from the app. */
export async function POST(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const householdId = parseInt((await params).householdId);
    const parsed = parsePush(await request.json().catch(() => null), true);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = applyPush(householdId, null, parsed.ok);
    if (result === null) return NextResponse.json({ error: "Household not found" }, { status: 404 });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result.ok, { status: 201 });
  } catch (error) {
    console.error("Error creating project:", error);
    return NextResponse.json({ error: "Failed to create project" }, { status: 500 });
  }
}
