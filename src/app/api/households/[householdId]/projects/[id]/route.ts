import { eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { projects } from "@/lib/db/schema";
import { validateApiRequest } from "@/lib/auth/validate";
import { applyPush, checkDependencies, findProject, parseHeaderEdit, parsePush, projectDetail, withEdited, writeDependencies } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string }> };

async function ids(params: Ctx["params"]) {
  const p = await params;
  return { householdId: parseInt(p.householdId), id: parseInt(p.id) };
}

const notFound = () => NextResponse.json({ error: "Project not found" }, { status: 404 });

export async function GET(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const { householdId, id } = await ids(params);
    const project = projectDetail(householdId, id);
    return project ? NextResponse.json(project) : notFound();
  } catch (error) {
    console.error("Error fetching project:", error);
    return NextResponse.json({ error: "Failed to fetch project" }, { status: 500 });
  }
}

/**
 * A new push of the plan from Claude. It replaces what Claude owns and keeps
 * what the household changed (see src/lib/projects.ts).
 */
export async function PUT(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const { householdId, id } = await ids(params);
    const parsed = parsePush(await request.json().catch(() => null), false);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = applyPush(householdId, id, parsed.ok);
    if (result === null) return notFound();
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: 400 });
    return NextResponse.json(result.ok);
  } catch (error) {
    console.error("Error pushing project:", error);
    return NextResponse.json({ error: "Failed to update project" }, { status: 500 });
  }
}

/** A change from the app. Each changed field is marked, so a push keeps it. */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const { householdId, id } = await ids(params);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Send a JSON object" }, { status: 400 });
    const parsed = parseHeaderEdit(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const project = findProject(householdId, id);
    if (!project) return notFound();
    const { fields, dependsOn } = parsed.ok;
    if (dependsOn) {
      const problem = checkDependencies(householdId, id, dependsOn);
      if (problem) return NextResponse.json({ error: problem }, { status: 400 });
    }
    const marked = Object.keys(fields).filter((f) => f !== "notes");
    if (dependsOn) marked.push("dependsOn");
    db.transaction((tx) => {
      tx.update(projects)
        .set({ ...(fields as Partial<typeof projects.$inferInsert>), edited: withEdited(project, marked), updatedAt: new Date().toISOString() })
        .where(eq(projects.id, id))
        .run();
      if (dependsOn) writeDependencies(tx, id, dependsOn);
    });
    return NextResponse.json(projectDetail(householdId, id));
  } catch (error) {
    console.error("Error updating project:", error);
    return NextResponse.json({ error: "Failed to update project" }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const { householdId, id } = await ids(params);
    if (!findProject(householdId, id)) return notFound();
    // The items, the diagrams, the versions and the links to other projects go with ON DELETE CASCADE.
    db.delete(projects).where(eq(projects.id, id)).run();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error deleting project:", error);
    return NextResponse.json({ error: "Failed to delete project" }, { status: 500 });
  }
}
