import { db } from "@/lib/db";
import { completions, tasks, type Completion, type Task } from "@/lib/db/schema";
import { desc, eq, inArray } from "drizzle-orm";
import { format, parseISO } from "date-fns";
import { calculateNextDue } from "./next-due";

/** Two rows from repeated taps on one chore: nothing in them is different. */
const isRepeat = (a: Completion, b: Completion) =>
  a.completedAt === b.completedAt && a.completedBy === b.completedBy && a.vendorId === b.vendorId && a.cost === b.cost;

/**
 * The dates of a chore before a completion. A completion from an older version
 * did not keep them, so work them out from the completions that are left.
 */
function datesBefore(task: Task, undone: Completion, left: Completion[]) {
  if (undone.previous) return undone.previous;
  const lastCompleted = left.map((c) => c.completedAt).sort().at(-1) ?? null;
  if (lastCompleted) return { lastCompleted, nextDue: calculateNextDue(task.frequency, parseISO(lastCompleted)) };
  // Never done: due today, except a chore with no schedule.
  const now = new Date();
  return { lastCompleted, nextDue: calculateNextDue(task.frequency, now) && format(now, "yyyy-MM-dd") };
}

/**
 * Take back the newest completion of a chore, with its repeats, and put the
 * dates of the chore back. Returns null when the chore has no completion.
 */
export function undoCompletion(task: Task) {
  return db.transaction((tx) => {
    const rows = tx.select().from(completions).where(eq(completions.taskId, task.id)).orderBy(desc(completions.id)).all();
    if (rows.length === 0) return null;
    let count = 1;
    while (count < rows.length && isRepeat(rows[0], rows[count])) count++;
    const undone = rows.slice(0, count);
    const dates = datesBefore(task, undone[count - 1], rows.slice(count));
    tx.delete(completions).where(inArray(completions.id, undone.map((c) => c.id))).run();
    tx.update(tasks).set({ ...dates, updatedAt: new Date().toISOString() }).where(eq(tasks.id, task.id)).run();
    return { ...dates, undone: count };
  });
}
