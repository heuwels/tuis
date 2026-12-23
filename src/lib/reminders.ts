import { and, eq, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { appliances, mealPlan, recipes, recurringCosts, tasks, vehicles } from "@/lib/db/schema";
import { dueOn } from "@/lib/finance/recurring";
import { withCostDates } from "@/lib/finance/recurring-store";
import { MAX_DAYS_BEFORE, remindersFor } from "@/lib/recipe-reminders";

// The dated things of a household that the app turns into notifications on
// the device, and that the calendar feed shows. The server sends facts, not
// notifications: each device picks the times and the person.
//
// All dates are YYYY-MM-DD and all times are HH:MM, with no time zone. The
// device reads them in its own time zone.

export interface MealPrepReminder {
  id: string;
  mealDate: string;
  slot: string;
  recipeId: number;
  recipeName: string;
  text: string;
  /** The local date and time of the reminder: YYYY-MM-DDTHH:MM */
  at: string;
}

export interface ChoreDue {
  id: number;
  name: string;
  area: string;
  nextDue: string;
  assignedTo: number | null;
}

export type HouseDateKind = "rego" | "insurance" | "vehicle-warranty" | "appliance-warranty" | "recurring";

export interface HouseDate {
  id: string;
  kind: HouseDateKind;
  title: string;
  date: string;
  /** Remind this many days before. When it is missing, the device decides. */
  leadDays?: number[];
}

export interface Upcoming {
  from: string;
  to: string;
  /** null when the token cannot read the area. */
  mealPrep: MealPrepReminder[] | null;
  chores: ChoreDue[] | null;
  houseDates: HouseDate[] | null;
}

/** How far ahead the house dates go, so the app can remind weeks before. */
export const HOUSE_DATE_LEAD_DAYS = 90;
export const MAX_DAYS = 60;

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The date part of a stored date, or null if it is not a date. */
function dateOf(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = value.slice(0, 10);
  return isDate(date) ? date : null;
}

function can(scopes: string[] | null, ...needed: string[]) {
  return scopes === null || needed.every((s) => scopes.includes(s));
}

export async function upcoming(options: {
  householdId: number;
  from: string;
  days: number;
  scopes: string[] | null;
}): Promise<Upcoming> {
  const { householdId, from, scopes } = options;
  const days = Math.min(Math.max(1, Math.floor(options.days)), MAX_DAYS);
  const to = addDays(from, days - 1);

  return {
    from,
    to,
    mealPrep: can(scopes, "meals:read", "recipes:read") ? await mealPrep(from, to) : null,
    chores: can(scopes, "tasks:read") ? await choresDue(householdId, to) : null,
    houseDates: can(scopes, "vehicles:read") || can(scopes, "appliances:read") || can(scopes, "finance:read")
      ? await houseDates(householdId, from, addDays(to, HOUSE_DATE_LEAD_DAYS), scopes)
      : null,
  };
}

async function mealPrep(from: string, to: string): Promise<MealPrepReminder[]> {
  // A reminder comes before its meal, so look at meals up to
  // MAX_DAYS_BEFORE days after the end of the window.
  const meals = await db
    .select({
      id: mealPlan.id,
      date: mealPlan.date,
      slot: mealPlan.slot,
      recipeId: mealPlan.recipeId,
      recipeName: recipes.name,
    })
    .from(mealPlan)
    .innerJoin(recipes, eq(mealPlan.recipeId, recipes.id))
    .where(and(gte(mealPlan.date, from), lte(mealPlan.date, addDays(to, MAX_DAYS_BEFORE))));

  const steps = await remindersFor([...new Set(meals.map((m) => m.recipeId!))]);
  const out: MealPrepReminder[] = [];
  for (const meal of meals) {
    const mealDate = dateOf(meal.date);
    if (!mealDate) continue;
    for (const step of steps.get(meal.recipeId!) ?? []) {
      const day = addDays(mealDate, -step.daysBefore);
      if (day < from || day > to) continue;
      out.push({
        id: `meal-${meal.id}-step-${step.id}`,
        mealDate,
        slot: meal.slot,
        recipeId: meal.recipeId!,
        recipeName: meal.recipeName,
        text: step.text,
        at: `${day}T${step.time}`,
      });
    }
  }
  return out.sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

async function choresDue(householdId: number, to: string): Promise<ChoreDue[]> {
  // Every chore due by the end of the window, the late ones too.
  const rows = await db
    .select({
      id: tasks.id,
      name: tasks.name,
      area: tasks.area,
      nextDue: tasks.nextDue,
      assignedTo: tasks.assignedTo,
    })
    .from(tasks)
    .where(and(eq(tasks.householdId, householdId), isNotNull(tasks.nextDue), lte(tasks.nextDue, `${to}~`)));
  const out: ChoreDue[] = [];
  for (const r of rows) {
    const nextDue = dateOf(r.nextDue);
    if (nextDue && nextDue <= to) out.push({ ...r, nextDue });
  }
  return out.sort((a, b) => a.nextDue.localeCompare(b.nextDue) || a.id - b.id);
}

async function houseDates(
  householdId: number,
  from: string,
  until: string,
  scopes: string[] | null
): Promise<HouseDate[]> {
  const out: HouseDate[] = [];
  const add = (id: string, kind: HouseDateKind, title: string, value: string | null, leadDays?: number[]) => {
    const date = dateOf(value);
    if (date && date >= from && date <= until) out.push({ id, kind, title, date, ...(leadDays && { leadDays }) });
  };

  const costs = await db.select().from(recurringCosts).where(and(eq(recurringCosts.householdId, householdId), isNull(recurringCosts.endedOn)));
  if (can(scopes, "finance:read")) {
    for (const c of costs) {
      if (c.remindDays !== null) add(`cost-${c.id}`, "recurring", c.name, dueOn(c, from), [c.remindDays]);
    }
  }

  if (can(scopes, "vehicles:read")) {
    // Vehicles belong to the whole server, not to a household.
    // A recurring cost of this household gives its own reminder, below.
    const own = can(scopes, "finance:read") ? costs.map((c) => c.id) : [];
    for (const v of withCostDates(await db.select().from(vehicles))) {
      if (!own.includes(v.regoCostId!)) add(`vehicle-${v.id}-rego`, "rego", `Rego for ${v.name}`, v.regoExpiry);
      if (!own.includes(v.insuranceCostId!)) add(`vehicle-${v.id}-insurance`, "insurance", `Insurance for ${v.name}`, v.insuranceExpiry);
      add(`vehicle-${v.id}-warranty`, "vehicle-warranty", `Warranty for ${v.name}`, v.warrantyExpiryDate);
    }
  }
  if (can(scopes, "appliances:read")) {
    const rows = await db.select().from(appliances).where(eq(appliances.householdId, householdId));
    for (const a of rows) {
      add(`appliance-${a.id}-warranty`, "appliance-warranty", `Warranty for ${a.name}`, a.warrantyExpiry);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
