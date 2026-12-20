import { and, asc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { appliances, households, inventoryItems, siteFeatures, sites, type InventoryItem } from "@/lib/db/schema";
import { parsePlace } from "@/lib/site/store";

// Inventory: the things in the house and where they are. The tools are here,
// so that a project plan can say "you own this" for its equipment.

type Result<T> = { ok: T } | { error: string; status?: number };

const TEXT_FIELDS = { name: 100, category: 50, unit: 20, spot: 200, notes: 2000 } as const;

export interface InventoryValues {
  name?: string;
  category?: string | null;
  quantity?: number | null;
  unit?: string | null;
  spot?: string | null;
  notes?: string | null;
  siteId?: number | null;
  featureKey?: string | null;
}

/** Check an item. Only the fields in the body change (PATCH). */
export function parseInventory(body: Record<string, unknown>, householdId: number, creating: boolean): Result<InventoryValues> {
  const out: InventoryValues = {};
  for (const [field, max] of Object.entries(TEXT_FIELDS) as [keyof typeof TEXT_FIELDS, number][]) {
    const v = body[field];
    if (v === undefined) continue;
    if (v !== null && typeof v !== "string") return { error: `${field} must be text` };
    const s = typeof v === "string" ? v.trim() : "";
    if (s.length > max) return { error: `${field} can have ${max} characters at most` };
    (out as Record<string, unknown>)[field] = s || null;
  }
  if (creating && !out.name) return { error: "name is required" };
  if ("name" in out && !out.name) return { error: "name cannot be empty" };
  if (body.quantity !== undefined) {
    if (body.quantity === null) out.quantity = null;
    else {
      const n = Number(body.quantity);
      if (typeof body.quantity === "boolean" || !Number.isFinite(n) || n < 0) return { error: "quantity must be a number of 0 or more" };
      out.quantity = n;
    }
  }
  const place = parsePlace(body, householdId);
  if (place && "error" in place) return place;
  if (place) Object.assign(out, place);
  return { ok: out };
}

export function householdExists(householdId: number): boolean {
  return !!db.select({ id: households.id }).from(households).where(eq(households.id, householdId)).get();
}

/** The name of the feature that a thing is in, for "where is the drill?". */
function placeNames(householdId: number) {
  const rows = db
    .select({ siteId: siteFeatures.siteId, key: siteFeatures.key, name: siteFeatures.name })
    .from(siteFeatures)
    .innerJoin(sites, eq(sites.id, siteFeatures.siteId))
    .where(eq(sites.householdId, householdId))
    .all();
  const map = new Map(rows.map((r) => [`${r.siteId}:${r.key}`, r.name ?? r.key]));
  return (siteId: number | null, key: string | null) => (siteId && key ? (map.get(`${siteId}:${key}`) ?? null) : null);
}

export function inventoryView(item: InventoryItem, place: string | null) {
  return { ...item, place };
}

export function listInventory(householdId: number, q?: string | null) {
  const name = placeNames(householdId);
  const rows = db.select().from(inventoryItems).where(eq(inventoryItems.householdId, householdId)).orderBy(asc(inventoryItems.name)).all();
  const query = q?.trim().toLowerCase();
  const view = rows.map((r) => inventoryView(r, name(r.siteId, r.featureKey)));
  if (!query) return view;
  return view.filter((r) => [r.name, r.category, r.spot, r.notes, r.place].some((v) => v?.toLowerCase().includes(query)));
}

export function getInventory(householdId: number, id: number) {
  const row = db.select().from(inventoryItems).where(and(eq(inventoryItems.id, id), eq(inventoryItems.householdId, householdId))).get();
  return row ? inventoryView(row, placeNames(householdId)(row.siteId, row.featureKey)) : null;
}

/** Everything that is in one feature of the site: inventory and appliances. */
export function thingsAt(householdId: number, siteId: number, featureKey: string) {
  const items = db
    .select()
    .from(inventoryItems)
    .where(and(eq(inventoryItems.householdId, householdId), eq(inventoryItems.siteId, siteId), eq(inventoryItems.featureKey, featureKey)))
    .all();
  const apps = db
    .select({ id: appliances.id, name: appliances.name })
    .from(appliances)
    .where(and(eq(appliances.siteId, siteId), eq(appliances.featureKey, featureKey)))
    .all();
  return { inventory: items.map((i) => ({ id: i.id, name: i.name, spot: i.spot, quantity: i.quantity, unit: i.unit })), appliances: apps };
}
