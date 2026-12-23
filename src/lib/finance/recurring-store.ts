import { and, asc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { format } from "date-fns";
import { db } from "@/lib/db";
import { properties, recurringCosts, recurringPrices, users, vehicles } from "@/lib/db/schema";
import { addPeriods, COST_KINDS, costFigures, dueOn, OUTCOMES, PERIOD_UNITS, sortPrices } from "./recurring";

export const MAX_REMIND_DAYS = 90;

type CostRow = typeof recurringCosts.$inferSelect;
type CostFields = Omit<typeof recurringCosts.$inferInsert, "id" | "householdId" | "createdAt" | "updatedAt">;
type PriceFields = Omit<typeof recurringPrices.$inferInsert, "id" | "costId" | "createdAt">;
type Body = Record<string, unknown>;

export const today = () => format(new Date(), "yyyy-MM-dd");

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

const fail = (error: string) => ({ error });
const textOrNull = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
const isAmount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Check the fields that the body has. A new cost needs the ones with no default. */
export function parseCost(body: Body, isNew: boolean): { fields: Partial<CostFields> } | { error: string } {
  const has = (key: string) => body[key] !== undefined;
  const fields: Partial<CostFields> = {};
  if (isNew || has("name")) {
    const name = textOrNull(body.name);
    if (!name) return fail("name is required");
    fields.name = name;
  }
  if (isNew || has("kind")) {
    const kind = COST_KINDS.find((k) => k === body.kind);
    if (!kind) return fail(`kind must be one of ${COST_KINDS.join(", ")}`);
    fields.kind = kind;
  }
  if (isNew || has("everyUnit")) {
    const unit = PERIOD_UNITS.find((u) => u === body.everyUnit);
    if (!unit) return fail(`everyUnit must be one of ${PERIOD_UNITS.join(", ")}`);
    fields.everyUnit = unit;
  }
  if (has("everyCount")) {
    const count = body.everyCount;
    if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > 60) return fail("everyCount must be a whole number from 1 to 60");
    fields.everyCount = count as number;
  }
  if (isNew || has("nextDue")) {
    if (!isDate(body.nextDue)) return fail("nextDue must be a date (YYYY-MM-DD)");
    fields.nextDue = body.nextDue;
  }
  for (const key of ["autoRenews", "isEstimate", "isRego"] as const) {
    if (!has(key)) continue;
    if (typeof body[key] !== "boolean") return fail(`${key} must be true or false`);
    fields[key] = body[key];
  }
  if (has("remindDays")) {
    const days = body.remindDays;
    if (days !== null && (!Number.isInteger(days) || (days as number) < 0 || (days as number) > MAX_REMIND_DAYS)) return fail(`remindDays must be null or a whole number from 0 to ${MAX_REMIND_DAYS}`);
    fields.remindDays = days as number | null;
  }
  for (const key of ["userId", "vehicleId", "propertyId"] as const) {
    if (!has(key)) continue;
    if (body[key] !== null && !Number.isInteger(body[key])) return fail(`${key} must be an ID or null`);
    fields[key] = body[key] as number | null;
  }
  if (has("endedOn")) {
    if (body.endedOn !== null && !isDate(body.endedOn)) return fail("endedOn must be a date (YYYY-MM-DD) or null");
    fields.endedOn = body.endedOn as string | null;
  }
  if (has("url")) {
    const url = textOrNull(body.url);
    if (url && !/^https?:\/\//i.test(url)) return fail("url must start with http:// or https://");
    fields.url = url;
  }
  for (const key of ["provider", "notes"] as const) if (has(key)) fields[key] = textOrNull(body[key]);
  return { fields };
}

export function parsePrice(body: Body, isNew: boolean): { fields: Partial<PriceFields> } | { error: string } {
  const fields: Partial<PriceFields> = {};
  if (isNew || body.amount !== undefined) {
    if (!isAmount(body.amount)) return fail("amount must be a number, 0 or more");
    fields.amount = body.amount;
  }
  if (isNew || body.date !== undefined) {
    if (!isDate(body.date)) return fail("date must be a date (YYYY-MM-DD)");
    fields.date = body.date;
  }
  if (body.outcome !== undefined) {
    const outcome = body.outcome === null ? null : OUTCOMES.find((o) => o === body.outcome);
    if (outcome === undefined) return fail(`outcome must be null or one of ${OUTCOMES.join(", ")}`);
    fields.outcome = outcome;
  }
  if (body.provider !== undefined) fields.provider = textOrNull(body.provider);
  if (body.notes !== undefined) fields.notes = textOrNull(body.notes);
  return { fields };
}

/** The person, the vehicle and the property must exist, and the property must be in the household. */
export function checkLinks(householdId: number, f: Partial<CostFields>): string | null {
  if (f.userId && !db.select({ id: users.id }).from(users).where(eq(users.id, f.userId)).get()) return "That person does not exist";
  if (f.vehicleId && !db.select({ id: vehicles.id }).from(vehicles).where(eq(vehicles.id, f.vehicleId)).get()) return "That vehicle does not exist";
  if (f.propertyId && !db.select({ id: properties.id }).from(properties).where(and(eq(properties.id, f.propertyId), eq(properties.householdId, householdId))).get()) return "That property does not exist";
  return null;
}

export function findCost(householdId: number, id: number): CostRow | undefined {
  return db.select().from(recurringCosts).where(and(eq(recurringCosts.id, id), eq(recurringCosts.householdId, householdId))).get();
}

/** The costs with their prices (newest first) and their figures. */
export function costsOf(rows: CostRow[], on = today()) {
  const ids = rows.map((r) => r.id);
  const all = ids.length ? db.select().from(recurringPrices).where(inArray(recurringPrices.costId, ids)).orderBy(asc(recurringPrices.date)).all() : [];
  return rows.map((row) => {
    const prices = sortPrices(all.filter((p) => p.costId === row.id));
    return { ...row, ...costFigures({ ...row, prices }, on), prices: prices.reverse() };
  });
}

export function listCosts(householdId: number) {
  return costsOf(db.select().from(recurringCosts).where(eq(recurringCosts.householdId, householdId)).all()).sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.id - b.id);
}

/** Save a new cost with its current price. The price starts one period before the due date, if the body does not say. */
export function createCost(householdId: number, fields: Partial<CostFields>, amount: number, since?: string): number {
  const cost = fields as CostFields;
  const period = { everyCount: cost.everyCount ?? 1, everyUnit: cost.everyUnit };
  const start = addPeriods(cost.nextDue, period, -1);
  const date = since ?? (start < today() ? start : today());
  return db.transaction((tx) => {
    const { id } = tx.insert(recurringCosts).values({ ...cost, householdId }).returning({ id: recurringCosts.id }).get();
    tx.insert(recurringPrices).values({ costId: id, date, amount, provider: cost.provider ?? null }).run();
    return id;
  });
}

/** Costs in use that hold a date of a vehicle: its rego or its insurance. */
export function vehicleCosts(on = today()) {
  const rows = db.select().from(recurringCosts).where(and(isNotNull(recurringCosts.vehicleId), isNull(recurringCosts.endedOn))).orderBy(asc(recurringCosts.id)).all();
  return rows.filter((r) => r.isRego || r.kind === "insurance").map((r) => ({ id: r.id, vehicleId: r.vehicleId!, isRego: r.isRego, provider: r.provider, dueOn: dueOn(r, on) }));
}

/**
 * Show the dates of the recurring costs on the vehicles. The cost holds the
 * date, so the household changes it in one place. A vehicle with no cost keeps
 * the date from its own form.
 */
export function withCostDates<T extends typeof vehicles.$inferSelect>(rows: T[]) {
  const costs = rows.length ? vehicleCosts() : [];
  return rows.map((v) => {
    const rego = costs.find((c) => c.vehicleId === v.id && c.isRego);
    const insurance = costs.find((c) => c.vehicleId === v.id && !c.isRego);
    return {
      ...v,
      regoCostId: rego?.id ?? null,
      insuranceCostId: insurance?.id ?? null,
      ...(rego && { regoExpiry: rego.dueOn }),
      ...(insurance && { insuranceExpiry: insurance.dueOn, insuranceProvider: insurance.provider ?? v.insuranceProvider }),
    };
  });
}
