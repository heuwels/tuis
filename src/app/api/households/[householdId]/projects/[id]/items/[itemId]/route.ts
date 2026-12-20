import { and, eq } from "drizzle-orm";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { projectItems, projects } from "@/lib/db/schema";
import { validateApiRequest } from "@/lib/auth/validate";
import { REMOVED, findProject, isItemKind, parseItemEdit, projectDetail, withEdited, withoutEdited } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string; itemId: string }> };

async function load(params: Ctx["params"]) {
  const p = await params;
  const householdId = parseInt(p.householdId);
  const id = parseInt(p.id);
  if (!findProject(householdId, id)) return null;
  const item = db
    .select()
    .from(projectItems)
    .where(and(eq(projectItems.id, parseInt(p.itemId)), eq(projectItems.projectId, id)))
    .get();
  return item ? { householdId, id, item } : null;
}

const notFound = () => NextResponse.json({ error: "Item not found" }, { status: 404 });
const touch = (id: number) => db.update(projects).set({ updatedAt: new Date().toISOString() }).where(eq(projects.id, id)).run();

/**
 * Tick an item, change its fields, or bring back an item that the household
 * removed. Body: { done?, userId?, restore?, ...fields }.
 */
export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") return NextResponse.json({ error: "Send a JSON object" }, { status: 400 });
    const found = await load(params);
    if (!found) return notFound();
    const { householdId, id, item } = found;
    if (!isItemKind(item.kind)) return notFound();

    const parsed = parseItemEdit(item.kind, body, false);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    if (body.done !== undefined && typeof body.done !== "boolean") {
      return NextResponse.json({ error: "done must be true or false" }, { status: 400 });
    }
    if (body.userId !== undefined && body.userId !== null && !Number.isInteger(body.userId)) {
      return NextResponse.json({ error: "userId must be a user ID" }, { status: 400 });
    }

    const set: Partial<typeof projectItems.$inferInsert> = { ...(parsed.ok as Partial<typeof projectItems.$inferInsert>) };
    const marked = item.origin === "claude" ? Object.keys(parsed.ok) : [];
    if (body.done !== undefined) {
      set.done = body.done;
      set.doneAt = body.done ? new Date().toISOString() : null;
      set.doneBy = body.done ? (body.userId ?? null) : null;
      // A push may resolve a question. Once the household ticks it, the push keeps the household's answer.
      if (item.kind === "question" && item.origin === "claude") marked.push("done");
    }
    let edited = withEdited(item, marked);
    if (body.restore === true) {
      edited = withoutEdited({ edited }, [REMOVED]);
      set.droppedAt = null;
    }
    set.edited = edited;
    db.update(projectItems).set(set).where(eq(projectItems.id, item.id)).run();
    touch(id);
    return NextResponse.json(projectDetail(householdId, id));
  } catch (error) {
    console.error("Error updating project item:", error);
    return NextResponse.json({ error: "Failed to update the item" }, { status: 500 });
  }
}

/**
 * Remove an item. An item that the household added is deleted. An item from
 * Claude is hidden and marked, so that the next push does not bring it back.
 */
export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;
    const found = await load(params);
    if (!found) return notFound();
    const { householdId, id, item } = found;
    if (item.origin === "user") {
      db.delete(projectItems).where(eq(projectItems.id, item.id)).run();
    } else {
      db.update(projectItems)
        .set({ droppedAt: new Date().toISOString(), edited: withEdited(item, [REMOVED]) })
        .where(eq(projectItems.id, item.id))
        .run();
    }
    touch(id);
    return NextResponse.json(projectDetail(householdId, id));
  } catch (error) {
    console.error("Error removing project item:", error);
    return NextResponse.json({ error: "Failed to remove the item" }, { status: 500 });
  }
}
