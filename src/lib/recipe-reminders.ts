import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { recipeReminders, type RecipeReminder } from "@/lib/db/schema";

// The prep steps of a recipe ("Take the beef out of the freezer"). The recipe
// routes read and write them. src/lib/reminders.ts turns them into reminders
// for the meals on the plan.

export interface ReminderInput {
  text: string;
  daysBefore: number;
  time: string;
}

export const MAX_DAYS_BEFORE = 14;
export const MAX_REMINDERS = 10;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Check the reminders that a client sends. Returns the clean list, or an
 * error message. Steps with no text are dropped, as the routes drop
 * ingredients with no name.
 */
export function parseReminders(input: unknown): { reminders: ReminderInput[] } | { error: string } {
  if (!Array.isArray(input)) return { error: "reminders must be a list" };
  const reminders: ReminderInput[] = [];
  for (const item of input) {
    if (!item || typeof item !== "object") return { error: "Each reminder must be an object" };
    const { text, daysBefore, time } = item as Record<string, unknown>;
    const clean = typeof text === "string" ? text.trim() : "";
    if (!clean) continue;
    if (clean.length > 200) return { error: "A reminder can have 200 characters at most" };
    const days = daysBefore === undefined ? 1 : Number(daysBefore);
    if (!Number.isInteger(days) || days < 0 || days > MAX_DAYS_BEFORE) {
      return { error: `daysBefore must be a whole number from 0 to ${MAX_DAYS_BEFORE}` };
    }
    const at = time === undefined ? "18:00" : String(time);
    if (!TIME.test(at)) return { error: "time must be HH:MM (24-hour)" };
    reminders.push({ text: clean, daysBefore: days, time: at });
  }
  if (reminders.length > MAX_REMINDERS) {
    return { error: `A recipe can have ${MAX_REMINDERS} reminders at most` };
  }
  return { reminders };
}

/** Replace the reminders of a recipe in one transaction. */
export function replaceReminders(recipeId: number, reminders: ReminderInput[]) {
  db.transaction((tx) => {
    tx.delete(recipeReminders).where(eq(recipeReminders.recipeId, recipeId)).run();
    reminders.forEach((r, i) => {
      tx.insert(recipeReminders)
        .values({ recipeId, text: r.text, daysBefore: r.daysBefore, time: r.time, sortOrder: i })
        .run();
    });
  });
}

export type ReminderView = Pick<RecipeReminder, "id" | "text" | "daysBefore" | "time">;

/** The reminders of some recipes, in their order, keyed by recipe ID. */
export async function remindersFor(recipeIds: number[]): Promise<Map<number, ReminderView[]>> {
  const map = new Map<number, ReminderView[]>();
  if (recipeIds.length === 0) return map;
  const rows = await db
    .select()
    .from(recipeReminders)
    .where(inArray(recipeReminders.recipeId, recipeIds))
    .orderBy(asc(recipeReminders.recipeId), asc(recipeReminders.sortOrder), asc(recipeReminders.id));
  for (const r of rows) {
    const list = map.get(r.recipeId) ?? [];
    list.push({ id: r.id, text: r.text, daysBefore: r.daysBefore, time: r.time });
    map.set(r.recipeId, list);
  }
  return map;
}
