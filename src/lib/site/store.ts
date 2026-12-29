import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { households, projects, siteFeatures, siteHistory, sites, type Site, type SiteFeatureRow } from "@/lib/db/schema";
import * as storage from "@/lib/storage";
import {
  ACCURACIES,
  Invalid,
  LIMIT_MM,
  MAX_FEATURES,
  bounds,
  isKey,
  metricsOf,
  moveFeature,
  parseFeature,
  pathLength,
  scaleGeometry,
  shapeDistance,
  shapeOf,
  type Accuracy,
  type Feature,
  type Geometry,
  type Point,
} from "./geometry";
import { imageSize } from "./png";
import { renderSite, type Proposal } from "./render";

// The site plan in the database. Each write keeps a copy of the site first
// (site_history), so that the household can undo a change from Claude.

export const MAX_HISTORY = 100;
export const MAX_BACKDROP_BYTES = 10 * 1024 * 1024;

export type Result<T> = { ok: T } | { error: string; status?: number };

export interface BackdropMeta {
  key: string;
  x: number;
  y: number;
  mmPerPx: number;
  widthPx: number;
  heightPx: number;
  rotation: number;
  opacity: number;
}

function json<T>(text: string | null, fallback: T): T {
  if (!text) return fallback;
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function toFeature(row: SiteFeatureRow): Feature {
  return {
    key: row.key,
    kind: row.kind as Feature["kind"],
    name: row.name,
    geometry: json<Geometry>(row.geometry, { type: "point", at: [0, 0] }),
    parent: row.parent,
    accuracy: row.accuracy as Accuracy,
    props: json(row.props, {}),
    notes: row.notes,
  };
}

function guard<T>(fn: () => T): T | { error: string } {
  try {
    return fn();
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    throw e;
  }
}

// ─── Sites ─────────────────────────────────────────────────────────────────

export function findSite(householdId: number, id: number): Site | undefined {
  return db.select().from(sites).where(and(eq(sites.id, id), eq(sites.householdId, householdId))).get();
}

export function loadFeatures(siteId: number): Feature[] {
  return db.select().from(siteFeatures).where(eq(siteFeatures.siteId, siteId)).orderBy(asc(siteFeatures.id)).all().map(toFeature);
}

function siteHeader(s: Site) {
  const backdrop = json<BackdropMeta | null>(s.backdrop, null);
  return {
    id: s.id,
    householdId: s.householdId,
    propertyId: s.propertyId,
    name: s.name,
    northDeg: s.northDeg,
    backdrop: backdrop ? { ...backdrop, url: `/api/uploads/${backdrop.key}` } : null,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
  };
}

export function listSites(householdId: number) {
  const rows = db.select().from(sites).where(eq(sites.householdId, householdId)).orderBy(asc(sites.id)).all();
  return rows.map((s) => ({ ...siteHeader(s), features: db.select({ id: siteFeatures.id }).from(siteFeatures).where(eq(siteFeatures.siteId, s.id)).all().length }));
}

export function siteDetail(householdId: number, id: number) {
  const s = findSite(householdId, id);
  if (!s) return null;
  const features = loadFeatures(id);
  return { ...siteHeader(s), features: features.map((f) => ({ ...f, metrics: metricsOf(f.geometry) })) };
}

export function parseSiteFields(body: Record<string, unknown>, creating: boolean): Result<{ name?: string; northDeg?: number | null; propertyId?: number | null }> {
  const out: { name?: string; northDeg?: number | null; propertyId?: number | null } = {};
  if (body.name !== undefined || creating) {
    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 100) return { error: "name must be text of 1 to 100 characters" };
    out.name = name;
  }
  if (body.northDeg !== undefined) {
    if (body.northDeg === null) out.northDeg = null;
    else {
      const deg = Number(body.northDeg);
      if (!Number.isFinite(deg)) return { error: "northDeg must be a number of degrees" };
      out.northDeg = ((deg % 360) + 360) % 360;
    }
  }
  if (body.propertyId !== undefined) {
    if (body.propertyId !== null && !Number.isInteger(body.propertyId)) return { error: "propertyId must be a property ID" };
    out.propertyId = body.propertyId as number | null;
  }
  return { ok: out };
}

export function createSite(householdId: number, fields: { name?: string; northDeg?: number | null; propertyId?: number | null }): number | null {
  if (!db.select({ id: households.id }).from(households).where(eq(households.id, householdId)).get()) return null;
  const res = db
    .insert(sites)
    .values({ householdId, name: fields.name!, northDeg: fields.northDeg ?? null, propertyId: fields.propertyId ?? null })
    .run() as unknown as { lastInsertRowid: number | bigint };
  return Number(res.lastInsertRowid);
}

// ─── History ───────────────────────────────────────────────────────────────

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

interface Snapshot {
  name: string;
  northDeg: number | null;
  backdrop: string | null;
  features: Feature[];
}

function snapshot(tx: Tx, site: Site, reason: string) {
  const features = tx.select().from(siteFeatures).where(eq(siteFeatures.siteId, site.id)).orderBy(asc(siteFeatures.id)).all().map(toFeature);
  const snap: Snapshot = { name: site.name, northDeg: site.northDeg, backdrop: site.backdrop, features };
  tx.insert(siteHistory).values({ siteId: site.id, reason: reason.slice(0, 200), snapshot: JSON.stringify(snap) }).run();
  // Keep the newest copies only.
  const old = tx
    .select({ id: siteHistory.id })
    .from(siteHistory)
    .where(eq(siteHistory.siteId, site.id))
    .orderBy(desc(siteHistory.id))
    .limit(1)
    .offset(MAX_HISTORY)
    .get();
  if (old) tx.delete(siteHistory).where(and(eq(siteHistory.siteId, site.id), lt(siteHistory.id, old.id + 1))).run();
}

export function listHistory(householdId: number, siteId: number) {
  if (!findSite(householdId, siteId)) return null;
  return db
    .select()
    .from(siteHistory)
    .where(eq(siteHistory.siteId, siteId))
    .orderBy(desc(siteHistory.id))
    .all()
    .map((h) => ({ id: h.id, reason: h.reason, createdAt: h.createdAt, features: json<Snapshot>(h.snapshot, { features: [] } as unknown as Snapshot).features.length }));
}

/** Put the site back as it was before a change. The current site is kept in the history first. */
export function restoreHistory(householdId: number, siteId: number, historyId: number): Result<{ features: number }> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  const row = db.select().from(siteHistory).where(and(eq(siteHistory.id, historyId), eq(siteHistory.siteId, siteId))).get();
  if (!row) return { error: "History entry not found", status: 404 };
  const snap = json<Snapshot | null>(row.snapshot, null);
  if (!snap) return { error: "The history entry cannot be read", status: 500 };
  db.transaction((tx) => {
    snapshot(tx, site, `Before the undo to ${row.createdAt ?? "an earlier version"}`);
    tx.delete(siteFeatures).where(eq(siteFeatures.siteId, siteId)).run();
    for (const f of snap.features) tx.insert(siteFeatures).values(featureRow(siteId, f)).run();
    tx.update(sites).set({ name: snap.name, northDeg: snap.northDeg, backdrop: snap.backdrop, updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: { features: snap.features.length } };
}

// ─── Features ──────────────────────────────────────────────────────────────

function featureRow(siteId: number, f: Feature) {
  return {
    siteId,
    key: f.key,
    kind: f.kind,
    name: f.name,
    geometry: JSON.stringify(f.geometry),
    parent: f.parent,
    accuracy: f.accuracy,
    props: JSON.stringify(f.props),
    notes: f.notes,
    updatedAt: new Date().toISOString(),
  };
}

export function parseFeatures(input: unknown, label = "features"): Feature[] | { error: string } {
  return guard(() => {
    if (!Array.isArray(input) || input.length === 0) throw new Invalid(`${label} must be a list of 1 or more features`);
    if (input.length > MAX_FEATURES) throw new Invalid(`${label} can have ${MAX_FEATURES} entries at most`);
    const seen = new Set<string>();
    return input.map((raw, i) => {
      const f = parseFeature(raw, `${label}[${i}]`);
      if (seen.has(f.key)) throw new Invalid(`${label}[${i}].key "${f.key}" is used twice`);
      seen.add(f.key);
      return f;
    });
  });
}

/** Parents and opening hosts must exist in the site after the change. */
function checkLinks(all: Map<string, Feature>, changed: Feature[]): string | null {
  for (const f of changed) {
    if (f.parent && !all.has(f.parent)) return `${f.key}: the parent "${f.parent}" is not in the site`;
    if (f.geometry.type === "opening") {
      const host = all.get(f.geometry.host);
      if (!host) return `${f.key}: the host "${f.geometry.host}" is not in the site`;
      if (host.geometry.type !== "line" && host.geometry.type !== "polygon") return `${f.key}: the host "${f.geometry.host}" must be a line or an area`;
      const hostLength = pathLength(host.geometry.points, host.geometry.type === "polygon");
      if (f.geometry.offset + f.geometry.width > hostLength + 1) return `${f.key}: the opening goes past the end of "${f.geometry.host}" (${Math.round(hostLength)} mm long)`;
    }
  }
  return null;
}

/** Add features, or replace them by key. One transaction. */
export function putFeatures(householdId: number, siteId: number, features: Feature[], reason: string): Result<{ created: string[]; updated: string[] }> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  const current = loadFeatures(siteId);
  const all = new Map(current.map((f) => [f.key, f]));
  for (const f of features) all.set(f.key, f);
  if (all.size > MAX_FEATURES) return { error: `A site can have ${MAX_FEATURES} features at most` };
  const problem = checkLinks(all, features);
  if (problem) return { error: problem };
  const existing = new Set(current.map((f) => f.key));
  const created: string[] = [];
  const updated: string[] = [];
  db.transaction((tx) => {
    snapshot(tx, site, reason);
    for (const f of features) {
      if (existing.has(f.key)) {
        tx.update(siteFeatures).set(featureRow(siteId, f)).where(and(eq(siteFeatures.siteId, siteId), eq(siteFeatures.key, f.key))).run();
        updated.push(f.key);
      } else {
        tx.insert(siteFeatures).values(featureRow(siteId, f)).run();
        created.push(f.key);
      }
    }
    tx.update(sites).set({ updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: { created, updated } };
}

/** The features that need a feature: children and the openings on it. */
function dependents(all: Feature[], keys: Set<string>): Feature[] {
  return all.filter((f) => !keys.has(f.key) && ((f.parent && keys.has(f.parent)) || (f.geometry.type === "opening" && keys.has(f.geometry.host))));
}

export function deleteFeatures(householdId: number, siteId: number, keys: string[], withDependents: boolean): Result<{ deleted: string[] }> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  if (keys.length === 0 || !keys.every(isKey)) return { error: "keys must be a list of feature keys" };
  const all = loadFeatures(siteId);
  const known = new Set(all.map((f) => f.key));
  const missing = keys.filter((k) => !known.has(k));
  if (missing.length) return { error: `Not in the site: ${missing.join(", ")}`, status: 404 };
  const remove = new Set(keys);
  // Children of children too.
  for (let deps = dependents(all, remove); deps.length; deps = dependents(all, remove)) {
    if (!withDependents) return { error: `Other features need these: ${deps.map((d) => d.key).join(", ")}. Delete them too, or send withDependents.` };
    for (const d of deps) remove.add(d.key);
  }
  db.transaction((tx) => {
    snapshot(tx, site, `Delete ${[...remove].join(", ")}`.slice(0, 200));
    tx.delete(siteFeatures).where(and(eq(siteFeatures.siteId, siteId), inArray(siteFeatures.key, [...remove]))).run();
    tx.update(sites).set({ updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: { deleted: [...remove] } };
}

/**
 * A change from the app: the name, the notes or the accuracy of one feature,
 * or `move: [dx, dy]` in millimetres. A move takes the features inside it too.
 */
export function patchFeature(householdId: number, siteId: number, key: string, body: Record<string, unknown>): Result<Feature> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  const row = db.select().from(siteFeatures).where(and(eq(siteFeatures.siteId, siteId), eq(siteFeatures.key, key))).get();
  if (!row) return { error: "Feature not found", status: 404 };
  const set: Partial<SiteFeatureRow> = {};
  for (const field of ["name", "notes"] as const) {
    if (body[field] === undefined) continue;
    if (body[field] !== null && typeof body[field] !== "string") return { error: `${field} must be text` };
    const v = typeof body[field] === "string" ? (body[field] as string).trim() : "";
    if (v.length > (field === "name" ? 100 : 2000)) return { error: `${field} is too long` };
    set[field] = v || null;
  }
  if (body.accuracy !== undefined) {
    if (!(ACCURACIES as readonly unknown[]).includes(body.accuracy)) return { error: "accuracy must be measured, traced or guessed" };
    set.accuracy = body.accuracy as string;
  }
  let moved: Feature[] = [];
  if (body.move !== undefined) {
    const move = body.move;
    if (!Array.isArray(move) || move.length !== 2 || !move.every((v) => typeof v === "number" && Number.isFinite(v))) return { error: "move must be [dx, dy] in millimetres" };
    if (row.kind === "boundary") return { error: "The boundary cannot move" };
    moved = moveFeature(loadFeatures(siteId), key, move[0], move[1]);
    const box = bounds(moved.map((f) => f.geometry));
    if (box && Math.max(-box.minX, -box.minY, box.maxX, box.maxY) > LIMIT_MM) return { error: "The new place is more than 1 km from the origin" };
    const own = moved.find((f) => f.key === key);
    if (own) set.geometry = JSON.stringify(own.geometry);
  }
  db.transaction((tx) => {
    snapshot(tx, site, `${moved.length && Object.keys(set).length === 1 ? "Move" : "Change"} ${key} in the app`);
    const updatedAt = new Date().toISOString();
    for (const f of moved) {
      tx.update(siteFeatures).set({ geometry: JSON.stringify(f.geometry), updatedAt }).where(and(eq(siteFeatures.siteId, siteId), eq(siteFeatures.key, f.key))).run();
    }
    tx.update(siteFeatures).set({ ...set, updatedAt }).where(eq(siteFeatures.id, row.id)).run();
  });
  return { ok: toFeature({ ...row, ...set }) };
}

// ─── Measure and calibrate ─────────────────────────────────────────────────

type Target = string | Point;

function targetShape(all: Map<string, Feature>, t: unknown, label: string) {
  if (Array.isArray(t) && t.length === 2 && t.every((v) => Number.isFinite(Number(v)))) {
    return { shape: { segments: [], points: [[Number(t[0]), Number(t[1])] as Point] }, name: `[${t[0]}, ${t[1]}]` };
  }
  if (typeof t !== "string") throw new Invalid(`${label} must be a feature key or [x, y]`);
  const f = all.get(t);
  if (!f) throw new Invalid(`${label}: "${t}" is not in the site`);
  const host = f.geometry.type === "opening" ? all.get(f.geometry.host)?.geometry : undefined;
  const shape = shapeOf(f.geometry, host);
  if (!shape) throw new Invalid(`${label}: "${t}" has no position`);
  return { shape, name: f.name ?? f.key };
}

/** Distance between two things, the area of an area, or the gap to the boundary. */
export function measure(householdId: number, siteId: number, body: Record<string, unknown>): Result<Record<string, unknown>> {
  if (!findSite(householdId, siteId)) return { error: "Site not found", status: 404 };
  const all = new Map(loadFeatures(siteId).map((f) => [f.key, f]));
  const r = guard((): { value: Record<string, unknown> } => ({ value: measureIn(all, body) }));
  return "error" in r ? r : { ok: r.value };
}

function measureIn(all: Map<string, Feature>, body: Record<string, unknown>): Record<string, unknown> {
  {
    if (body.from !== undefined || body.to !== undefined) {
      const a = targetShape(all, body.from as Target, "from");
      const b = targetShape(all, body.to as Target, "to");
      const mm = Math.round(shapeDistance(a.shape, b.shape));
      return { from: a.name, to: b.name, distanceMm: mm, distanceM: Math.round(mm / 10) / 100 };
    }
    if (typeof body.feature === "string") {
      const f = all.get(body.feature);
      if (!f) throw new Invalid(`"${body.feature}" is not in the site`);
      const out: Record<string, unknown> = { feature: f.key, accuracy: f.accuracy, ...metricsOf(f.geometry) };
      // The gap to the nearest edge of the boundary.
      const boundary = [...all.values()].find((x) => x.kind === "boundary" && x.geometry.type === "polygon");
      if (boundary && boundary.key !== f.key && boundary.geometry.type === "polygon") {
        const edges = { segments: boundary.geometry.points.map((p, i, ps) => [p, ps[(i + 1) % ps.length]] as [Point, Point]), points: boundary.geometry.points };
        const host = f.geometry.type === "opening" ? all.get(f.geometry.host)?.geometry : undefined;
        const shape = shapeOf(f.geometry, host);
        if (shape) out.gapToBoundaryMm = Math.round(shapeDistance({ ...shape, polygon: undefined }, edges));
      }
      return out;
    }
    throw new Invalid("Send from and to, or feature");
  }
}

/**
 * Scale the drawing so that one length is right, for example "the back fence
 * is 15.2 m". Every feature that is not measured scales about the origin, and
 * the photo too. The reference feature becomes measured.
 */
export function calibrate(householdId: number, siteId: number, body: Record<string, unknown>): Result<{ factor: number; scaled: number }> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  const all = loadFeatures(siteId);
  const ref = all.find((f) => f.key === body.feature);
  if (!ref) return { error: "feature must be the key of a line, an area or an opening in the site" };
  const length = Number(body.lengthMm);
  if (!Number.isFinite(length) || length <= 0) return { error: "lengthMm must be the real length in millimetres" };
  let current: number;
  const g = ref.geometry;
  if (g.type === "opening") current = g.width;
  else if (g.type === "line" || g.type === "polygon") {
    if (body.side !== undefined) {
      const side = Number(body.side);
      const sides = metricsOf(g).sides ?? [];
      if (!Number.isInteger(side) || side < 0 || side >= sides.length) return { error: `side must be a number from 0 to ${sides.length - 1}` };
      current = sides[side];
    } else if (g.type === "line") current = pathLength(g.points, false);
    else return { error: "For an area, send side: the number of the side, from 0" };
  } else return { error: "A point has no length. Use a line, an area or an opening." };
  if (current <= 0) return { error: "The feature has no length" };
  const factor = length / current;
  if (factor < 0.05 || factor > 20) return { error: `That length scales the drawing by ${factor.toFixed(2)}. Check the length and the feature.` };
  if (ref.accuracy === "measured" && Math.abs(factor - 1) > 0.001) return { error: `${ref.key} is measured already. Change its accuracy first, or calibrate with another feature.` };

  let scaled = 0;
  const backdrop = json<BackdropMeta | null>(site.backdrop, null);
  db.transaction((tx) => {
    snapshot(tx, site, `Calibrate: ${ref.key} is ${length} mm`);
    for (const f of all) {
      if (f.accuracy === "measured") continue;
      const next: Feature = { ...f, geometry: scaleGeometry(f.geometry, factor), accuracy: f.key === ref.key ? "measured" : f.accuracy };
      tx.update(siteFeatures).set(featureRow(siteId, next)).where(and(eq(siteFeatures.siteId, siteId), eq(siteFeatures.key, f.key))).run();
      scaled++;
    }
    const next = backdrop ? { ...backdrop, x: backdrop.x * factor, y: backdrop.y * factor, mmPerPx: backdrop.mmPerPx * factor } : null;
    tx.update(sites).set({ backdrop: next ? JSON.stringify(next) : site.backdrop, updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: { factor: Math.round(factor * 10000) / 10000, scaled } };
}

// ─── Backdrop ──────────────────────────────────────────────────────────────

/** Put a photo under the drawing, or move it. Body: { imageBase64?, x?, y?, mmPerPx?, rotation?, opacity? }. */
export function setBackdrop(householdId: number, siteId: number, body: Record<string, unknown>): Result<BackdropMeta> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  const current = json<BackdropMeta | null>(site.backdrop, null);
  let image: { key: string; widthPx: number; heightPx: number } | null = current ? { key: current.key, widthPx: current.widthPx, heightPx: current.heightPx } : null;
  if (body.imageBase64 !== undefined) {
    if (typeof body.imageBase64 !== "string") return { error: "imageBase64 must be text" };
    const clean = body.imageBase64.replace(/^data:[^,]*,/, "");
    const data = Buffer.from(clean, "base64");
    if (data.length === 0) return { error: "imageBase64 is empty" };
    if (data.length > MAX_BACKDROP_BYTES) return { error: "The photo can be 10 MB at most" };
    const size = imageSize(data);
    if (!size) return { error: "The photo must be a PNG or a JPEG" };
    image = { key: storage.put("sites", size.type === "png" ? "backdrop.png" : "backdrop.jpg", data), widthPx: size.width, heightPx: size.height };
  }
  if (!image) return { error: "Send imageBase64 first" };
  const num = (v: unknown, fallback: number, label: string, min = -Infinity, max = Infinity) => {
    if (v === undefined) return fallback;
    const n = Number(v);
    if (!Number.isFinite(n) || n < min || n > max) throw new Invalid(`${label} must be a number from ${min} to ${max}`);
    return n;
  };
  const next = guard(() => ({
    key: image!.key,
    widthPx: image!.widthPx,
    heightPx: image!.heightPx,
    x: num(body.x, current?.x ?? 0, "x", -1_000_000, 1_000_000),
    y: num(body.y, current?.y ?? 0, "y", -1_000_000, 1_000_000),
    mmPerPx: num(body.mmPerPx, current?.mmPerPx ?? 20, "mmPerPx", 0.01, 10_000),
    rotation: num(body.rotation, current?.rotation ?? 0, "rotation", -360, 360),
    opacity: num(body.opacity, current?.opacity ?? 0.6, "opacity", 0, 1),
  }));
  if ("error" in next) return next;
  db.transaction((tx) => {
    snapshot(tx, site, body.imageBase64 !== undefined ? "New photo under the drawing" : "Move the photo");
    tx.update(sites).set({ backdrop: JSON.stringify(next), updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: next };
}

export function clearBackdrop(householdId: number, siteId: number): Result<true> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  // The file stays in the uploads, so that the history can bring it back.
  db.transaction((tx) => {
    snapshot(tx, site, "Remove the photo");
    tx.update(sites).set({ backdrop: null, updatedAt: new Date().toISOString() }).where(eq(sites.id, siteId)).run();
  });
  return { ok: true };
}

function backdropHref(meta: BackdropMeta): string | null {
  const file = storage.get(meta.key);
  return file ? `data:${file.contentType};base64,${file.data.toString("base64")}` : null;
}

// ─── Proposals ─────────────────────────────────────────────────────────────

export interface StoredProposal {
  siteId: number;
  add: Feature[];
  remove: string[];
}

/** Check a proposal from a project push. Nothing is written. */
export function parseProposal(input: unknown): StoredProposal | null | { error: string } {
  if (input === null) return null;
  return guard(() => {
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Invalid("site must be an object: { siteId, add, remove }");
    const p = input as Record<string, unknown>;
    if (!Number.isInteger(p.siteId)) throw new Invalid("site.siteId must be a site ID");
    const add = p.add === undefined ? [] : parseFeatures(p.add, "site.add");
    if (!Array.isArray(add)) throw new Invalid(add.error);
    const remove = p.remove === undefined ? [] : p.remove;
    if (!Array.isArray(remove) || !remove.every(isKey)) throw new Invalid("site.remove must be a list of feature keys");
    if (add.length === 0 && remove.length === 0) throw new Invalid("site needs add or remove");
    return { siteId: p.siteId as number, add, remove: remove as string[] };
  });
}

export function readProposal(text: string | null): StoredProposal | null {
  return json<StoredProposal | null>(text, null);
}

/** Make the changes of a project in its site. The site is kept in the history first. */
export function applyProposal(householdId: number, projectId: number): Result<{ siteId: number; added: string[]; removed: string[] }> {
  const project = db.select().from(projects).where(and(eq(projects.id, projectId), eq(projects.householdId, householdId))).get();
  if (!project) return { error: "Project not found", status: 404 };
  const proposal = readProposal(project.proposal);
  if (!proposal) return { error: "The project has no changes to the site plan" };
  if (project.proposalAppliedAt) return { error: "The changes are in the site plan already", status: 409 };
  const site = findSite(householdId, proposal.siteId);
  if (!site) return { error: "The site of the project is not there any more", status: 404 };
  const current = loadFeatures(site.id);
  const remove = new Set(proposal.remove);
  const all = new Map(current.filter((f) => !remove.has(f.key)).map((f) => [f.key, f]));
  for (const f of proposal.add) all.set(f.key, f);
  const problem = checkLinks(all, proposal.add);
  if (problem) return { error: problem };
  const existing = new Set(current.map((f) => f.key));
  db.transaction((tx) => {
    snapshot(tx, site, `Project: ${project.title}`);
    if (remove.size) tx.delete(siteFeatures).where(and(eq(siteFeatures.siteId, site.id), inArray(siteFeatures.key, [...remove]))).run();
    for (const f of proposal.add) {
      if (existing.has(f.key) && !remove.has(f.key)) tx.update(siteFeatures).set(featureRow(site.id, f)).where(and(eq(siteFeatures.siteId, site.id), eq(siteFeatures.key, f.key))).run();
      else tx.insert(siteFeatures).values(featureRow(site.id, f)).run();
    }
    const now = new Date().toISOString();
    tx.update(sites).set({ updatedAt: now }).where(eq(sites.id, site.id)).run();
    tx.update(projects).set({ proposalAppliedAt: now, updatedAt: now }).where(eq(projects.id, projectId)).run();
  });
  return { ok: { siteId: site.id, added: proposal.add.map((f) => f.key), removed: [...remove].filter((k) => existing.has(k)) } };
}

// ─── Render ────────────────────────────────────────────────────────────────

export interface RenderQuery {
  projectId?: number | null;
  backdrop?: boolean;
  labels?: boolean;
  sizes?: boolean;
  focus?: string | null;
  outline: boolean;
  zoom: number;
}

export function renderQuery(url: URL): RenderQuery {
  const flag = (name: string, fallback: boolean) => {
    const v = url.searchParams.get(name);
    return v === null ? fallback : v !== "0" && v !== "false";
  };
  const project = url.searchParams.get("project");
  return {
    projectId: project ? parseInt(project) : null,
    backdrop: flag("backdrop", false),
    labels: flag("labels", true),
    sizes: flag("sizes", true),
    focus: url.searchParams.get("focus"),
    outline: flag("outline", false),
    zoom: Math.min(8, Math.max(1, Number(url.searchParams.get("zoom")) || 1)),
  };
}

export function render(householdId: number, siteId: number, q: RenderQuery): Result<{ svg: string; width: number; height: number }> {
  const site = findSite(householdId, siteId);
  if (!site) return { error: "Site not found", status: 404 };
  let proposal: Proposal | null = null;
  if (q.projectId) {
    const project = db.select().from(projects).where(and(eq(projects.id, q.projectId), eq(projects.householdId, householdId))).get();
    if (!project) return { error: "Project not found", status: 404 };
    const p = readProposal(project.proposal);
    // After the changes are in the site, the site shows them.
    if (p && p.siteId === siteId && !project.proposalAppliedAt) proposal = { add: p.add, remove: p.remove };
  }
  if (q.focus && !isKey(q.focus)) return { error: "focus must be a feature key" };
  const meta = json<BackdropMeta | null>(site.backdrop, null);
  const href = q.backdrop && meta ? backdropHref(meta) : null;
  return {
    ok: renderSite(loadFeatures(siteId), {
      name: site.name,
      northDeg: site.northDeg,
      backdrop: href && meta ? { ...meta, href } : null,
      proposal,
      labels: q.labels,
      sizes: q.sizes,
      focus: q.focus,
      outline: q.outline,
      zoom: q.zoom,
    }),
  };
}

/** The site of a household that a link names, for the location of a thing. */
export function featureName(householdId: number, siteId: number | null, key: string | null): string | null {
  if (!siteId || !key) return null;
  const row = db
    .select({ name: siteFeatures.name, key: siteFeatures.key })
    .from(siteFeatures)
    .innerJoin(sites, eq(sites.id, siteFeatures.siteId))
    .where(and(eq(siteFeatures.siteId, siteId), eq(siteFeatures.key, key), eq(sites.householdId, householdId)))
    .get();
  return row ? (row.name ?? row.key) : null;
}

// ─── Places ────────────────────────────────────────────────────────────────

export interface Place {
  siteId: number | null;
  featureKey: string | null;
}

/**
 * Where a thing is: { siteId, featureKey } in a body. Undefined when the body
 * has neither field, so that an update from an older client leaves the place.
 * Both null clears it.
 */
export function parsePlace(body: Record<string, unknown>, householdId: number | null): Place | undefined | { error: string } {
  if (body.siteId === undefined && body.featureKey === undefined) return undefined;
  const siteId = body.siteId ?? null;
  const featureKey = body.featureKey ?? null;
  if (siteId === null) return featureKey === null ? { siteId: null, featureKey: null } : { error: "featureKey needs a siteId" };
  if (!Number.isInteger(siteId)) return { error: "siteId must be a site ID" };
  const site = db.select().from(sites).where(eq(sites.id, siteId as number)).get();
  if (!site || (householdId !== null && site.householdId !== householdId)) return { error: `Site ${siteId} not found` };
  if (featureKey !== null) {
    if (!isKey(featureKey)) return { error: "featureKey must be a feature key" };
    const f = db.select({ id: siteFeatures.id }).from(siteFeatures).where(and(eq(siteFeatures.siteId, site.id), eq(siteFeatures.key, featureKey))).get();
    if (!f) return { error: `"${featureKey}" is not in site ${siteId}` };
  }
  return { siteId: site.id, featureKey: featureKey as string | null };
}
