import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { mealPlan, recipes } from "@/lib/db/schema";
import { addDays, upcoming } from "@/lib/reminders";

// The calendar feed (RFC 5545). A calendar app subscribes to
// /api/households/:id/calendar.ics and reads it again every hour or so.
// The feed only reads: nothing in a calendar app changes Tuis.

export type CalendarEvent =
  | { uid: string; summary: string; description?: string; category: string; date: string }
  | { uid: string; summary: string; description?: string; category: string; start: string; minutes: number };

/** Escape a TEXT value. */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Fold a content line at 75 octets, never inside a UTF-8 character. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const n = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // a folded line starts with a space
    if (size + n > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += n;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (date: string) => date.replace(/-/g, "");

/** YYYY-MM-DDTHH:MM plus minutes, as a floating local DATE-TIME. */
function localDateTime(start: string, plusMinutes = 0): string {
  const d = new Date(`${start}:00Z`);
  d.setUTCMinutes(d.getUTCMinutes() + plusMinutes);
  return d.toISOString().slice(0, 19).replace(/[-:]/g, "");
}

export function buildCalendar(name: string, events: CalendarEvent[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Tuis//Tuis//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(name)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  for (const e of events) {
    lines.push("BEGIN:VEVENT", `UID:${e.uid}`, `DTSTAMP:${stamp}`);
    if ("date" in e) {
      lines.push(`DTSTART;VALUE=DATE:${compactDate(e.date)}`, `DTEND;VALUE=DATE:${compactDate(addDays(e.date, 1))}`);
      lines.push("TRANSP:TRANSPARENT");
    } else {
      lines.push(`DTSTART:${localDateTime(e.start)}`, `DTEND:${localDateTime(e.start, e.minutes)}`);
    }
    lines.push(`SUMMARY:${escapeText(e.summary)}`);
    if (e.description) lines.push(`DESCRIPTION:${escapeText(e.description)}`);
    lines.push(`CATEGORIES:${escapeText(e.category)}`, "END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}

const SLOT_LABELS: Record<string, string> = { main: "Dinner", side: "Side", dessert: "Dessert" };

/** How far back and ahead the feed goes, in days. */
export const FEED_PAST_DAYS = 14;
export const FEED_DAYS = 60;

/** The events of a household, for the areas that the scopes can read. */
export async function householdEvents(
  householdId: number,
  today: string,
  scopes: string[] | null
): Promise<CalendarEvent[]> {
  const can = (s: string) => scopes === null || scopes.includes(s);
  const from = addDays(today, -FEED_PAST_DAYS);
  const data = await upcoming({ householdId, from, days: FEED_PAST_DAYS + FEED_DAYS, scopes });
  const events: CalendarEvent[] = [];

  if (can("meals:read")) {
    const meals = await db
      .select({
        id: mealPlan.id,
        date: mealPlan.date,
        slot: mealPlan.slot,
        customMeal: mealPlan.customMeal,
        notes: mealPlan.notes,
        recipeName: recipes.name,
      })
      .from(mealPlan)
      .leftJoin(recipes, eq(mealPlan.recipeId, recipes.id))
      .where(and(gte(mealPlan.date, from), lte(mealPlan.date, data.to)));
    for (const m of meals) {
      const what = (can("recipes:read") ? m.recipeName : null) ?? m.customMeal ?? "Meal";
      const date = m.date.slice(0, 10);
      events.push({
        uid: `meal-${m.id}@tuis`,
        summary: `${SLOT_LABELS[m.slot] ?? m.slot}: ${what}`,
        description: m.notes ?? undefined,
        category: "Meals",
        date,
      });
    }
  }

  for (const p of data.mealPrep ?? []) {
    events.push({
      uid: `${p.id}@tuis`,
      summary: p.text,
      description: `For ${p.recipeName} on ${p.mealDate}`,
      category: "Meal prep",
      start: p.at,
      minutes: 15,
    });
  }

  for (const c of data.chores ?? []) {
    events.push({ uid: `chore-${c.id}@tuis`, summary: c.name, description: c.area, category: "Chores", date: c.nextDue });
  }

  for (const h of data.houseDates ?? []) {
    events.push({ uid: `${h.id}@tuis`, summary: h.title, category: "House", date: h.date });
  }

  return events;
}
