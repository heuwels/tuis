import { eq, max, and } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { projectItems, projects } from "@/lib/db/schema";
import { validateApiRequest } from "@/lib/auth/validate";
import { findProject, isItemKind, parseItemEdit, projectDetail } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string }> };

/** An item that the household adds in the app. A push never touches it. */
export async function POST(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const p = await params;
    const householdId = parseInt(p.householdId);
    const id = parseInt(p.id);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Send a JSON object" }, { status: 400 });
    if (!isItemKind(body.kind)) return NextResponse.json({ error: "kind must be material, equipment, step or question" }, { status: 400 });
    const parsed = parseItemEdit(body.kind, body, true);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (!findProject(householdId, id)) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    const last = db
      .select({ n: max(projectItems.sortOrder) })
      .from(projectItems)
      .where(and(eq(projectItems.projectId, id), eq(projectItems.kind, body.kind)))
      .get();
    db.insert(projectItems)
      .values({
        ...(parsed.ok as Partial<typeof projectItems.$inferInsert>),
        name: String(parsed.ok.name),
        projectId: id,
        kind: body.kind,
        origin: "user",
        sortOrder: (last?.n ?? -1) + 1,
      })
      .run();
    db.update(projects).set({ updatedAt: new Date().toISOString() }).where(eq(projects.id, id)).run();
    return NextResponse.json(projectDetail(householdId, id), { status: 201 });
  } catch (error) {
    console.error("Error adding project item:", error);
    return NextResponse.json({ error: "Failed to add the item" }, { status: 500 });
  }
}
