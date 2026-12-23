import { NextResponse } from "@/lib/http";
import { db } from "@/lib/db";
import { tasks, completions } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { format } from "date-fns";
import { calculateNextDue } from "@/lib/tasks/next-due";
import { undoCompletion } from "@/lib/tasks/completion";
import { syncTask } from "@/lib/calendar";
import { validateApiRequest } from "@/lib/auth/validate";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ householdId: string; id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { householdId, id } = await params;
    const body = await request.json();
    const completedDateStr = body.completedDate || format(new Date(), "yyyy-MM-dd");
    const vendorId = body.vendorId || null;
    const cost = body.cost || null;
    const completedBy = body.completedBy || null;

    // Get the task to find its frequency
    const task = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, parseInt(id)), eq(tasks.householdId, parseInt(householdId))))
      .limit(1);

    if (task.length === 0) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // Always calculate next due from today, even if backdating the completion
    const nextDue = calculateNextDue(task[0].frequency, new Date());

    // Record the completion
    await db.insert(completions).values({
      taskId: parseInt(id),
      completedAt: completedDateStr,
      completedBy: completedBy,
      vendorId: vendorId,
      cost: cost,
      previous: { lastCompleted: task[0].lastCompleted, nextDue: task[0].nextDue },
    });

    // Update the task
    await db
      .update(tasks)
      .set({
        lastCompleted: completedDateStr,
        nextDue: nextDue,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(tasks.id, parseInt(id)));

    // Sync to Google Calendar (if connected and task is syncable)
    const updatedTask = await db
      .select()
      .from(tasks)
      .where(eq(tasks.id, parseInt(id)))
      .limit(1);
    if (updatedTask[0]) {
      syncTask(updatedTask[0]).catch(console.error);
    }

    return NextResponse.json({
      success: true,
      lastCompleted: completedDateStr,
      nextDue: nextDue,
    });
  } catch (error) {
    console.error("Error completing task:", error);
    return NextResponse.json({ error: "Failed to complete task" }, { status: 500 });
  }
}

/** Undo the newest completion, for a chore that was ticked by mistake. */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ householdId: string; id: string }> }
) {
  try {
    const authError = await validateApiRequest(request);
    if (authError) return authError;

    const { householdId, id } = await params;
    const [task] = await db
      .select()
      .from(tasks)
      .where(and(eq(tasks.id, parseInt(id)), eq(tasks.householdId, parseInt(householdId))));
    if (!task) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    const result = undoCompletion(task);
    if (!result) return NextResponse.json({ error: "This chore is not done yet" }, { status: 409 });

    syncTask({ ...task, lastCompleted: result.lastCompleted, nextDue: result.nextDue }).catch(console.error);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Error undoing completion:", error);
    return NextResponse.json({ error: "Failed to undo the completion" }, { status: 500 });
  }
}
