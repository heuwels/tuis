import { and, eq, inArray } from "drizzle-orm";
import { addDays, format } from "date-fns";
import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { projectItems, tasks, userHouseholds } from "@/lib/db/schema";
import { requestScopes } from "@/lib/auth/validate";
import { badBody, body, handle, ids } from "@/lib/site/route-helpers";
import { findProject, isDate } from "@/lib/projects";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ householdId: string; id: string }> };

/**
 * Make chores from the steps of a project. Each chore is due once.
 * Body: { itemIds?, startDate?, spread?, assignedTo? }.
 * - itemIds: the steps. The default is every step that is not done.
 * - startDate: the due date of the first chore. The default is today.
 * - spread: true gives each chore the next day.
 * A step that has a chore already (same name, area and household) is skipped.
 * A token also needs tasks:write.
 */
export async function POST(request: Request, { params }: Ctx) {
  return handle(request, "make the chores", async () => {
    const auth = await requestScopes(request);
    if ("error" in auth) return auth.error;
    if (auth.scopes && !auth.scopes.includes("tasks:write")) {
      return NextResponse.json({ error: "Insufficient scope. Required: tasks:write" }, { status: 403 });
    }
    const { householdId, id } = await ids(params);
    const project = findProject(householdId, parseInt(id));
    if (!project) return NextResponse.json({ error: "Project not found" }, { status: 404 });
    const b = await body(request);
    if (!b) return badBody();

    if (b.itemIds !== undefined && (!Array.isArray(b.itemIds) || !b.itemIds.every(Number.isInteger))) {
      return NextResponse.json({ error: "itemIds must be a list of item IDs" }, { status: 400 });
    }
    if (b.startDate !== undefined && !isDate(b.startDate)) {
      return NextResponse.json({ error: "startDate must be a date (YYYY-MM-DD)" }, { status: 400 });
    }
    let assignedTo: number | null = null;
    if (b.assignedTo !== undefined && b.assignedTo !== null) {
      const user = Number.isInteger(b.assignedTo)
        ? db
            .select({ id: userHouseholds.userId })
            .from(userHouseholds)
            .where(and(eq(userHouseholds.userId, b.assignedTo as number), eq(userHouseholds.householdId, householdId)))
            .get()
        : undefined;
      if (!user) return NextResponse.json({ error: "assignedTo must be a member of the household" }, { status: 400 });
      assignedTo = user.id;
    }

    const where = [eq(projectItems.projectId, project.id), eq(projectItems.kind, "step")];
    let steps = db.select().from(projectItems).where(and(...where)).all().filter((s) => !s.droppedAt);
    if (b.itemIds) {
      const wanted = new Set(b.itemIds as number[]);
      const missing = [...wanted].filter((i) => !steps.some((s) => s.id === i));
      if (missing.length) return NextResponse.json({ error: `Not steps of this project: ${missing.join(", ")}` }, { status: 400 });
      steps = steps.filter((s) => wanted.has(s.id));
    } else {
      steps = steps.filter((s) => !s.done);
    }
    steps.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id);
    if (steps.length === 0) return NextResponse.json({ error: "The project has no open steps" }, { status: 400 });

    const area = project.title.slice(0, 100);
    const names = steps.map((s) => s.name);
    const existing = new Set(
      db
        .select({ name: tasks.name })
        .from(tasks)
        .where(and(eq(tasks.householdId, householdId), eq(tasks.area, area), inArray(tasks.name, names)))
        .all()
        .map((t) => t.name)
    );
    const start = b.startDate ? new Date(`${b.startDate}T00:00:00`) : new Date();
    const created: { id: number; name: string; nextDue: string }[] = [];
    const skipped: string[] = [];
    db.transaction((tx) => {
      let day = 0;
      for (const step of steps) {
        if (existing.has(step.name)) {
          skipped.push(step.name);
          continue;
        }
        const nextDue = format(addDays(start, b.spread === true ? day++ : 0), "yyyy-MM-dd");
        const res = tx
          .insert(tasks)
          .values({
            name: step.name,
            area,
            frequency: "once",
            notes: `Project: ${project.title}`,
            extendedNotes: step.body ?? null,
            assignedTo,
            householdId,
            nextDue,
          })
          .run() as unknown as { lastInsertRowid: number | bigint };
        created.push({ id: Number(res.lastInsertRowid), name: step.name, nextDue });
      }
    });
    return NextResponse.json({ created, skipped }, { status: created.length ? 201 : 200 });
  });
}
