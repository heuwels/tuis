import { NextResponse } from "@/lib/http";
import { validateApiRequest } from "@/lib/auth/validate";
import { projectTimeline } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string }> };

/** The open projects on one timeline, with their dates and their cost. */
export async function GET(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    return NextResponse.json(projectTimeline(parseInt((await params).householdId)));
  } catch (error) {
    console.error("Error building the project timeline:", error);
    return NextResponse.json({ error: "Failed to build the timeline" }, { status: 500 });
  }
}
