import { and, asc, eq, inArray } from "drizzle-orm";
import { format } from "date-fns";
import { db } from "@/lib/db";
import {
  projectDependencies,
  projectDiagrams,
  projectItems,
  projects,
  projectVersions,
  vendors,
  type Project,
  type ProjectDiagram,
  type ProjectItem,
  sites,
} from "@/lib/db/schema";
import { parseProposal, readProposal, type StoredProposal } from "@/lib/site/store";
import { buildSchedule, estimateDays, projectsBefore } from "@/lib/schedule";

// Projects: a plan that Claude pushes ("Move the shed and lay a patio") and
// that the household ticks off in the app.
//
// A push replaces what Claude owns and keeps what the household did:
// - Items match the items of the last push by `key`.
// - A field that the household changed in the app is in `edited`. A push
//   does not overwrite it.
// - An item that is no longer in the push is deleted, unless the household
//   ticked it or changed it. Then it is kept and marked dropped.
// - Items that the household added in the app are never touched.
// - A list that the push leaves out stays as it is. An empty list clears it.

export const STATUSES = ["planning", "ready", "in_progress", "on_hold", "done", "cancelled"] as const;
export type ProjectStatus = (typeof STATUSES)[number];
export const ITEM_KINDS = ["material", "equipment", "step", "question"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];
export const SOURCES = ["owned", "buy", "hire", "borrow"] as const;
export const CHART_TYPES = ["bar", "pie", "timeline"] as const;

export const MAX_ITEMS = 300;
export const MAX_DIAGRAMS = 30;
export const MAX_DURATION_DAYS = 3650;
export const MAX_SVG_BYTES = 200_000;
const MAX_TEXT = 200;
const MAX_BODY = 20_000;

/** A marker in `edited`: the household removed the item. A push keeps it removed. */
export const REMOVED = "$removed";

/** The fields that each kind of item uses. The order is the order of the API. */
const ITEM_FIELDS: Record<ItemKind, readonly ItemField[]> = {
  material: ["section", "name", "body", "quantity", "unit", "unitPrice", "supplier", "url", "priceDate", "vendorId"],
  equipment: ["section", "name", "body", "quantity", "unit", "unitPrice", "supplier", "url", "priceDate", "source"],
  step: ["section", "name", "body", "diagramKey", "duration"],
  question: ["section", "name", "body", "done"],
};

type ItemField =
  | "section"
  | "name"
  | "body"
  | "quantity"
  | "unit"
  | "unitPrice"
  | "supplier"
  | "url"
  | "priceDate"
  | "source"
  | "diagramKey"
  | "duration"
  | "vendorId"
  | "done";

export type ItemValues = Partial<Record<ItemField, string | number | boolean | null>>;

export interface ItemInput {
  key: string;
  values: ItemValues;
}

export interface DiagramInput {
  key: string;
  title: string;
  kind: "svg" | "chart";
  source: string;
  caption: string | null;
}

export interface PushInput {
  title?: string;
  summary?: string | null;
  status?: ProjectStatus;
  budget?: number | null;
  targetDate?: string | null;
  startDate?: string | null;
  durationDays?: number | null;
  /** The IDs of the projects that must be done first. */
  dependsOn?: number[];
  note?: string | null;
  items: Partial<Record<ItemKind, ItemInput[]>>;
  diagrams?: DiagramInput[];
  /** Changes to the site plan: { siteId, add, remove }. null takes them away. */
  site?: StoredProposal | null;
}

type Result<T> = { ok: T } | { error: string };

// ─── Checks ────────────────────────────────────────────────────────────────

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function slug(text: string): string {
  const s = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/, "");
  return s || "item";
}

class Invalid extends Error {}

function str(value: unknown, field: string, max = MAX_TEXT): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Invalid(`${field} must be text`);
  const clean = value.trim();
  if (clean.length > max) throw new Invalid(`${field} can have ${max} characters at most`);
  return clean || null;
}

function num(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Invalid(`${field} must be a number of 0 or more`);
  return n;
}

function date(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!isDate(value)) throw new Invalid(`${field} must be a date as YYYY-MM-DD`);
  return value;
}

function url(value: unknown, field: string): string | null {
  const s = str(value, field, 2000);
  if (s === null) return null;
  if (!/^https?:\/\//i.test(s)) throw new Invalid(`${field} must start with http:// or https://`);
  return s;
}

function wholeDays(value: unknown, field: string): number | null {
  const n = num(value, field);
  if (n !== null && (!Number.isInteger(n) || n < 1 || n > MAX_DURATION_DAYS)) {
    throw new Invalid(`${field} must be a whole number of days from 1 to ${MAX_DURATION_DAYS}`);
  }
  return n;
}

function projectIds(value: unknown, field: string): number[] {
  if (value === null) return [];
  if (!Array.isArray(value) || !value.every((v) => Number.isInteger(v) && v > 0)) throw new Invalid(`${field} must be a list of project IDs`);
  return [...new Set(value as number[])].sort((a, b) => a - b);
}

/** Check one field of an item. */
function itemField(field: ItemField, value: unknown, label: string): string | number | boolean | null {
  switch (field) {
    case "name":
      return str(value, label);
    case "body":
      return str(value, label, MAX_BODY);
    case "section":
    case "unit":
    case "supplier":
    case "duration":
      return str(value, label, 100);
    case "quantity":
    case "unitPrice":
      return num(value, label);
    case "url":
      return url(value, label);
    case "priceDate":
      return date(value, label);
    case "source": {
      const s = str(value, label);
      if (s !== null && !(SOURCES as readonly string[]).includes(s)) {
        throw new Invalid(`${label} must be one of ${SOURCES.join(", ")}`);
      }
      return s;
    }
    case "diagramKey": {
      const s = str(value, label, 64);
      if (s !== null && !KEY.test(s)) throw new Invalid(`${label} must be a diagram key`);
      return s;
    }
    case "vendorId": {
      if (value === undefined || value === null) return null;
      if (!Number.isInteger(value) || (value as number) < 1) throw new Invalid(`${label} must be a vendor ID`);
      return value as number;
    }
    case "done":
      if (value === undefined || value === null) return false;
      if (typeof value !== "boolean") throw new Invalid(`${label} must be true or false`);
      return value;
  }
}

/** The names that a push uses for the item fields, when they differ. */
const PUSH_ALIASES: Partial<Record<ItemKind, Partial<Record<string, ItemField>>>> = {
  material: { notes: "body" },
  equipment: { notes: "body" },
  step: { title: "name", diagram: "diagramKey", phase: "section" },
  question: { text: "name", answer: "body", resolved: "done" },
};

function pushItems(kind: ItemKind, input: unknown, plural: string): ItemInput[] {
  if (!Array.isArray(input)) throw new Invalid(`${plural} must be a list`);
  if (input.length > MAX_ITEMS) throw new Invalid(`${plural} can have ${MAX_ITEMS} entries at most`);
  const fields = ITEM_FIELDS[kind];
  const aliases = PUSH_ALIASES[kind] ?? {};
  const seen = new Set<string>();
  const out: ItemInput[] = [];
  input.forEach((raw, i) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Invalid(`${plural}[${i}] must be an object`);
    const entry = raw as Record<string, unknown>;
    const values: ItemValues = {};
    for (const [name, value] of Object.entries(entry)) {
      if (name === "key") continue;
      const field = (aliases[name] ?? name) as ItemField;
      if (!fields.includes(field)) continue;
      values[field] = itemField(field, value, `${plural}[${i}].${name}`);
    }
    if (!values.name) {
      const nameField = Object.entries(aliases).find(([, f]) => f === "name")?.[0] ?? "name";
      throw new Invalid(`${plural}[${i}].${nameField} is required`);
    }
    let key: string;
    if (entry.key !== undefined) {
      if (typeof entry.key !== "string" || !KEY.test(entry.key)) {
        throw new Invalid(`${plural}[${i}].key must be lowercase letters, digits, '.', '_' or '-'`);
      }
      if (seen.has(entry.key)) throw new Invalid(`${plural}[${i}].key "${entry.key}" is used twice`);
      key = entry.key;
    } else {
      const base = slug(String(values.name));
      key = base;
      for (let n = 2; seen.has(key); n++) key = `${base}-${n}`;
    }
    seen.add(key);
    out.push({ key, values });
  });
  return out;
}

const SVG_REFUSED: [RegExp, string][] = [
  [/<script/i, "script"],
  [/<foreignObject/i, "foreignObject"],
  [/<!DOCTYPE|<!ENTITY/i, "a DOCTYPE or an entity"],
  [/<(iframe|object|embed|image|audio|video|animate|set)\b/i, "an embedded element or an animation"],
  [/\son[a-z]+\s*=/i, "an event attribute"],
  [/javascript:|data:/i, "a javascript: or data: link"],
  [/(?:xlink:)?href\s*=\s*["']\s*(?!#)/i, "a link that does not start with #"],
  [/url\(\s*["']?\s*(?!#)/i, "a url() that does not start with #"],
  [/@import/i, "@import"],
];

/** An SVG diagram must be plain drawing: no scripts, no links out, no embeds. */
export function checkSvg(svg: string): string | null {
  if (new TextEncoder().encode(svg).length > MAX_SVG_BYTES) return `an SVG can have ${MAX_SVG_BYTES} bytes at most`;
  if (!/^\s*(<\?xml[^>]*\?>\s*)?<svg[\s>]/i.test(svg)) return "an SVG must start with <svg";
  if (!/<\/svg>\s*$/i.test(svg)) return "an SVG must end with </svg>";
  for (const [pattern, what] of SVG_REFUSED) {
    if (pattern.test(svg)) return `an SVG cannot contain ${what}`;
  }
  return null;
}

function chart(input: unknown, label: string): string {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Invalid(`${label} must be an object`);
  const c = input as Record<string, unknown>;
  const type = c.type;
  if (!(CHART_TYPES as readonly unknown[]).includes(type)) throw new Invalid(`${label}.type must be one of ${CHART_TYPES.join(", ")}`);
  const unit = str(c.unit, `${label}.unit`, 20);
  if (type === "timeline") {
    if (!Array.isArray(c.items) || c.items.length === 0 || c.items.length > 50) {
      throw new Invalid(`${label}.items must be a list of 1 to 50 entries`);
    }
    const items = c.items.map((raw, i) => {
      const it = (raw ?? {}) as Record<string, unknown>;
      const name = str(it.label, `${label}.items[${i}].label`, 100);
      if (!name) throw new Invalid(`${label}.items[${i}].label is required`);
      const start = date(it.start, `${label}.items[${i}].start`);
      const end = date(it.end, `${label}.items[${i}].end`) ?? start;
      if (!start || !end || end < start) throw new Invalid(`${label}.items[${i}] needs a start and an end on or after it`);
      return { label: name, start, end };
    });
    return JSON.stringify({ type, items });
  }
  if (!Array.isArray(c.data) || c.data.length === 0 || c.data.length > 50) {
    throw new Invalid(`${label}.data must be a list of 1 to 50 entries`);
  }
  const data = c.data.map((raw, i) => {
    const d = (raw ?? {}) as Record<string, unknown>;
    const name = str(d.label, `${label}.data[${i}].label`, 100);
    if (!name) throw new Invalid(`${label}.data[${i}].label is required`);
    const value = num(d.value, `${label}.data[${i}].value`);
    if (value === null) throw new Invalid(`${label}.data[${i}].value is required`);
    return { label: name, value };
  });
  return JSON.stringify(unit ? { type, unit, data } : { type, data });
}

function diagrams(input: unknown): DiagramInput[] {
  if (!Array.isArray(input)) throw new Invalid("diagrams must be a list");
  if (input.length > MAX_DIAGRAMS) throw new Invalid(`diagrams can have ${MAX_DIAGRAMS} entries at most`);
  const seen = new Set<string>();
  return input.map((raw, i) => {
    const label = `diagrams[${i}]`;
    if (!raw || typeof raw !== "object") throw new Invalid(`${label} must be an object`);
    const d = raw as Record<string, unknown>;
    if (typeof d.key !== "string" || !KEY.test(d.key)) throw new Invalid(`${label}.key must be lowercase letters, digits, '.', '_' or '-'`);
    if (seen.has(d.key)) throw new Invalid(`${label}.key "${d.key}" is used twice`);
    seen.add(d.key);
    const title = str(d.title, `${label}.title`);
    if (!title) throw new Invalid(`${label}.title is required`);
    const caption = str(d.caption, `${label}.caption`, 1000);
    if (d.svg !== undefined && d.chart !== undefined) throw new Invalid(`${label} needs svg or chart, not both`);
    if (typeof d.svg === "string") {
      const problem = checkSvg(d.svg);
      if (problem) throw new Invalid(`${label}: ${problem}`);
      return { key: d.key, title, kind: "svg", source: d.svg.trim(), caption };
    }
    if (d.chart !== undefined) return { key: d.key, title, kind: "chart", source: chart(d.chart, `${label}.chart`), caption };
    throw new Invalid(`${label} needs svg or chart`);
  });
}

const PLURALS: Record<ItemKind, string> = {
  material: "materials",
  equipment: "equipment",
  step: "steps",
  question: "questions",
};

/** Check a push from Claude. Nothing is written. */
export function parsePush(body: unknown, creating: boolean): Result<PushInput> {
  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Invalid("The plan must be a JSON object");
    const b = body as Record<string, unknown>;
    const out: PushInput = { items: {} };
    if (b.title !== undefined || creating) {
      const title = str(b.title, "title");
      if (!title) throw new Invalid("title is required");
      out.title = title;
    }
    if (b.summary !== undefined) out.summary = str(b.summary, "summary", MAX_BODY);
    if (b.status !== undefined) {
      if (!(STATUSES as readonly unknown[]).includes(b.status)) throw new Invalid(`status must be one of ${STATUSES.join(", ")}`);
      out.status = b.status as ProjectStatus;
    }
    if (b.budget !== undefined) out.budget = num(b.budget, "budget");
    if (b.targetDate !== undefined) out.targetDate = date(b.targetDate, "targetDate");
    if (b.startDate !== undefined) out.startDate = date(b.startDate, "startDate");
    if (b.durationDays !== undefined) out.durationDays = wholeDays(b.durationDays, "durationDays");
    if (b.dependsOn !== undefined) out.dependsOn = projectIds(b.dependsOn, "dependsOn");
    if (b.note !== undefined) out.note = str(b.note, "note", 1000);
    for (const kind of ITEM_KINDS) {
      const plural = PLURALS[kind];
      if (b[plural] !== undefined) out.items[kind] = pushItems(kind, b[plural], plural);
    }
    if (b.diagrams !== undefined) out.diagrams = diagrams(b.diagrams);
    if (b.site !== undefined) {
      const site = parseProposal(b.site);
      if (site && "error" in site) throw new Invalid(site.error);
      out.site = site;
    }
    return { ok: out };
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    throw e;
  }
}

/** Check an item that the household adds or changes in the app. */
export function parseItemEdit(kind: ItemKind, body: Record<string, unknown>, requireName: boolean): Result<ItemValues> {
  try {
    const values: ItemValues = {};
    for (const field of ITEM_FIELDS[kind]) {
      if (field === "done") continue;
      if (body[field] !== undefined) values[field] = itemField(field, body[field], field);
    }
    if (requireName && !values.name) throw new Invalid("name is required");
    if ("name" in values && !values.name) throw new Invalid("name cannot be empty");
    return { ok: values };
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    throw e;
  }
}

export const HEADER_FIELDS = ["title", "summary", "status", "budget", "targetDate", "startDate", "durationDays"] as const;
type HeaderField = (typeof HEADER_FIELDS)[number];

/** Check a change to the header of a project from the app. */
export function parseHeaderEdit(body: Record<string, unknown>): Result<{ fields: Partial<Record<HeaderField | "notes", string | number | null>>; dependsOn?: number[] }> {
  try {
    const out: Partial<Record<HeaderField | "notes", string | number | null>> = {};
    if (body.title !== undefined) {
      const title = str(body.title, "title");
      if (!title) throw new Invalid("title cannot be empty");
      out.title = title;
    }
    if (body.summary !== undefined) out.summary = str(body.summary, "summary", MAX_BODY);
    if (body.status !== undefined) {
      if (!(STATUSES as readonly unknown[]).includes(body.status)) throw new Invalid(`status must be one of ${STATUSES.join(", ")}`);
      out.status = body.status as string;
    }
    if (body.budget !== undefined) out.budget = num(body.budget, "budget");
    if (body.targetDate !== undefined) out.targetDate = date(body.targetDate, "targetDate");
    if (body.startDate !== undefined) out.startDate = date(body.startDate, "startDate");
    if (body.durationDays !== undefined) out.durationDays = wholeDays(body.durationDays, "durationDays");
    if (body.notes !== undefined) out.notes = str(body.notes, "notes", MAX_BODY);
    return { ok: { fields: out, ...(body.dependsOn !== undefined && { dependsOn: projectIds(body.dependsOn, "dependsOn") }) } };
  } catch (e) {
    if (e instanceof Invalid) return { error: e.message };
    throw e;
  }
}

export function isItemKind(value: unknown): value is ItemKind {
  return (ITEM_KINDS as readonly unknown[]).includes(value);
}

// ─── Writes ────────────────────────────────────────────────────────────────

function editedOf(row: { edited: string }): string[] {
  try {
    const list = JSON.parse(row.edited);
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function hasHouseholdState(row: ProjectItem): boolean {
  return editedOf(row).length > 0 || (row.done && row.kind !== "question");
}

/** Vendor IDs in the push must be vendors of the household. */
function checkVendors(householdId: number, input: PushInput): string | null {
  const ids = new Set<number>();
  for (const list of Object.values(input.items)) {
    for (const item of list ?? []) if (typeof item.values.vendorId === "number") ids.add(item.values.vendorId);
  }
  for (const id of ids) {
    const row = db.select({ id: vendors.id }).from(vendors).where(and(eq(vendors.id, id), eq(vendors.householdId, householdId))).get();
    if (!row) return `vendorId ${id} is not a vendor of this household`;
  }
  return null;
}

/** The links between the projects of a household: project ID to the IDs that must be done first. */
function dependencyMap(householdId: number): Map<number, number[]> {
  const rows = db
    .select({ projectId: projectDependencies.projectId, dependsOnId: projectDependencies.dependsOnId })
    .from(projectDependencies)
    .innerJoin(projects, eq(projects.id, projectDependencies.projectId))
    .where(eq(projects.householdId, householdId))
    .orderBy(asc(projectDependencies.dependsOnId))
    .all();
  const map = new Map<number, number[]>();
  for (const r of rows) map.set(r.projectId, [...(map.get(r.projectId) ?? []), r.dependsOnId]);
  return map;
}

/** The projects to do first must be in the household, and they cannot wait for this project. */
export function checkDependencies(householdId: number, projectId: number | null, dependsOn: number[]): string | null {
  const rows = db.select({ id: projects.id, title: projects.title }).from(projects).where(eq(projects.householdId, householdId)).all();
  const titles = new Map(rows.map((r) => [r.id, r.title]));
  const map = dependencyMap(householdId);
  const links = rows.map((r) => ({ id: r.id, dependsOn: map.get(r.id) ?? [] }));
  for (const id of dependsOn) {
    if (!titles.has(id)) return `dependsOn: project ${id} is not in the household`;
    if (id === projectId) return "dependsOn: a project cannot depend on itself";
    if (projectId !== null && projectsBefore(id, links).has(projectId)) {
      return `dependsOn: "${titles.get(id)}" already waits for "${titles.get(projectId)}"`;
    }
  }
  return null;
}

type Writer = Pick<typeof db, "delete" | "insert">;

export function writeDependencies(tx: Writer, projectId: number, dependsOn: number[]): void {
  tx.delete(projectDependencies).where(eq(projectDependencies.projectId, projectId)).run();
  for (const dependsOnId of dependsOn) tx.insert(projectDependencies).values({ projectId, dependsOnId }).run();
}

export interface PushOutcome {
  id: number;
  version: number;
  created: boolean;
  /** Fields that the household changed. The push did not overwrite them. */
  kept: string[];
  /** Items that left the plan but stay, because the household used them. */
  dropped: string[];
  warnings: string[];
}

/**
 * Create a project, or apply a push to one. Runs in one transaction.
 * Returns null when the project is not in the household.
 */
export function applyPush(householdId: number, projectId: number | null, input: PushInput): Result<PushOutcome> | null {
  const vendorProblem = checkVendors(householdId, input);
  if (vendorProblem) return { error: vendorProblem };
  if (input.site) {
    const site = db.select({ id: sites.id }).from(sites).where(and(eq(sites.id, input.site.siteId), eq(sites.householdId, householdId))).get();
    if (!site) return { error: `site.siteId: site ${input.site.siteId} is not in the household` };
  }

  if (input.dependsOn) {
    const problem = checkDependencies(householdId, projectId, input.dependsOn);
    if (problem) return { error: problem };
  }

  const warnings: string[] = [];
  const kept: string[] = [];
  const dropped: string[] = [];
  const now = new Date().toISOString();

  const outcome = db.transaction((tx) => {
    if (projectId === null) {
      const res = tx
        .insert(projects)
        .values({ householdId, title: input.title!, status: input.status ?? "planning" })
        .run() as unknown as { lastInsertRowid: number | bigint };
      projectId = Number(res.lastInsertRowid);
    }
    const project = tx.select().from(projects).where(and(eq(projects.id, projectId), eq(projects.householdId, householdId))).get();
    if (!project) return null;
    const created = project.version === 0;

    // The header.
    const editedHeader = editedOf(project);
    const header: Partial<Project> = {};
    for (const field of HEADER_FIELDS) {
      if (input[field] === undefined) continue;
      if (editedHeader.includes(field) && input[field] !== project[field]) {
        kept.push(`project.${field}`);
        continue;
      }
      (header as Record<string, unknown>)[field] = input[field];
    }
    if (input.dependsOn !== undefined) {
      const current = dependencyMap(householdId).get(project.id) ?? [];
      if (!editedHeader.includes("dependsOn")) writeDependencies(tx, project.id, input.dependsOn);
      else if (current.join() !== input.dependsOn.join()) kept.push("project.dependsOn");
    }
    // The changes to the site plan. After the household puts them into the
    // site, a push cannot change them.
    if (input.site !== undefined) {
      if (project.proposalAppliedAt) {
        warnings.push("site: the changes are in the site plan already, so the push did not change them. Change the site with the site tools.");
      } else {
        header.proposal = input.site ? JSON.stringify(input.site) : null;
      }
    }
    const version = project.version + 1;
    tx.update(projects)
      .set({ ...header, version, updatedAt: now })
      .where(eq(projects.id, project.id))
      .run();

    // The items.
    for (const kind of ITEM_KINDS) {
      const incoming = input.items[kind];
      if (incoming === undefined) continue;
      const existing = tx
        .select()
        .from(projectItems)
        .where(and(eq(projectItems.projectId, project.id), eq(projectItems.kind, kind), eq(projectItems.origin, "claude")))
        .all();
      const byKey = new Map(existing.map((row) => [row.key, row]));
      const fields = ITEM_FIELDS[kind];

      incoming.forEach((item, sortOrder) => {
        const row = byKey.get(item.key);
        byKey.delete(item.key);
        if (!row) {
          const values: Record<string, unknown> = { projectId: project!.id, kind, key: item.key, origin: "claude", sortOrder };
          for (const field of fields) values[field] = item.values[field] ?? (field === "done" ? false : null);
          tx.insert(projectItems).values(values as typeof projectItems.$inferInsert).run();
          return;
        }
        const edited = editedOf(row);
        const set: Record<string, unknown> = { sortOrder };
        if (!edited.includes(REMOVED)) set.droppedAt = null;
        for (const field of fields) {
          const value = item.values[field] ?? (field === "done" ? false : null);
          if (edited.includes(field)) {
            if (value !== row[field]) kept.push(`${PLURALS[kind]}.${item.key}.${field}`);
            continue;
          }
          set[field] = value;
        }
        if (questionDoneChanged(kind, set, row)) set.doneAt = set.done ? now : null;
        tx.update(projectItems).set(set).where(eq(projectItems.id, row.id)).run();
      });

      // Items that left the plan.
      for (const row of byKey.values()) {
        if (hasHouseholdState(row)) {
          if (!row.droppedAt) tx.update(projectItems).set({ droppedAt: now }).where(eq(projectItems.id, row.id)).run();
          dropped.push(`${PLURALS[kind]}.${row.key}`);
        } else {
          tx.delete(projectItems).where(eq(projectItems.id, row.id)).run();
        }
      }
    }

    // The diagrams belong to Claude. The versions keep the old ones.
    if (input.diagrams !== undefined) {
      tx.delete(projectDiagrams).where(eq(projectDiagrams.projectId, project.id)).run();
      input.diagrams.forEach((d, sortOrder) => {
        tx.insert(projectDiagrams).values({ projectId: project!.id, ...d, sortOrder }).run();
      });
    }

    // Steps that name a diagram that is not there.
    const diagramKeys = new Set(
      tx.select({ key: projectDiagrams.key }).from(projectDiagrams).where(eq(projectDiagrams.projectId, project.id)).all().map((d) => d.key)
    );
    for (const step of input.items.step ?? []) {
      const key = step.values.diagramKey;
      if (typeof key === "string" && !diagramKeys.has(key)) warnings.push(`steps.${step.key} names diagram "${key}", which the project does not have`);
    }

    const { note, ...payload } = input;
    tx.insert(projectVersions)
      .values({ projectId: project.id, version, note: note ?? null, payload: JSON.stringify(serialisePush(payload)) })
      .run();

    return { id: project.id, version, created, kept, dropped, warnings };
  });

  return outcome === null ? null : { ok: outcome };
}

function questionDoneChanged(kind: ItemKind, set: Record<string, unknown>, row: ProjectItem): boolean {
  return kind === "question" && "done" in set && set.done !== row.done;
}

/** The push in the shape that Claude sends, for the version history. */
function serialisePush(input: Omit<PushInput, "note">) {
  const out: Record<string, unknown> = {};
  for (const field of HEADER_FIELDS) if (input[field] !== undefined) out[field] = input[field];
  if (input.dependsOn !== undefined) out.dependsOn = input.dependsOn;
  for (const kind of ITEM_KINDS) {
    const list = input.items[kind];
    if (list) out[PLURALS[kind]] = list.map((i) => ({ key: i.key, ...i.values }));
  }
  if (input.site !== undefined) out.site = input.site;
  if (input.diagrams) {
    out.diagrams = input.diagrams.map((d) =>
      d.kind === "svg" ? { key: d.key, title: d.title, caption: d.caption, svg: d.source } : { key: d.key, title: d.title, caption: d.caption, chart: JSON.parse(d.source) }
    );
  }
  return out;
}

/** Add a field name to `edited`, once. */
export function withEdited(row: { edited: string }, fields: string[]): string {
  const list = editedOf(row);
  for (const f of fields) if (!list.includes(f)) list.push(f);
  return JSON.stringify(list);
}

export function withoutEdited(row: { edited: string }, fields: string[]): string {
  return JSON.stringify(editedOf(row).filter((f) => !fields.includes(f)));
}

// ─── Reads ─────────────────────────────────────────────────────────────────

export interface ItemView {
  id: number;
  kind: ItemKind;
  key: string | null;
  origin: "claude" | "user";
  section: string | null;
  name: string;
  body: string | null;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  cost: number | null;
  supplier: string | null;
  url: string | null;
  priceDate: string | null;
  source: string | null;
  diagramKey: string | null;
  duration: string | null;
  vendorId: number | null;
  edited: string[];
  done: boolean;
  doneAt: string | null;
  doneBy: number | null;
  dropped: boolean;
  removed: boolean;
}

export interface DiagramView {
  id: number;
  key: string;
  title: string;
  kind: "svg" | "chart";
  svg?: string;
  chart?: unknown;
  caption: string | null;
}

export interface Totals {
  materials: number;
  equipment: number;
  total: number;
  spent: number;
  unpriced: number;
  steps: number;
  stepsDone: number;
  openQuestions: number;
}

/** The cost of an item, or null when it has no price. Owned and borrowed equipment costs nothing. */
export function itemCost(item: Pick<ProjectItem, "kind" | "quantity" | "unitPrice" | "source">): number | null {
  if (item.kind !== "material" && item.kind !== "equipment") return null;
  if (item.kind === "equipment" && (item.source === "owned" || item.source === "borrow")) return 0;
  if (item.unitPrice === null) return null;
  return Math.round((item.quantity ?? 1) * item.unitPrice * 100) / 100;
}

function itemView(row: ProjectItem): ItemView {
  const edited = editedOf(row);
  return {
    id: row.id,
    kind: row.kind as ItemKind,
    key: row.key,
    origin: row.origin as "claude" | "user",
    section: row.section,
    name: row.name,
    body: row.body,
    quantity: row.quantity,
    unit: row.unit,
    unitPrice: row.unitPrice,
    cost: itemCost(row),
    supplier: row.supplier,
    url: row.url,
    priceDate: row.priceDate,
    source: row.source,
    diagramKey: row.diagramKey,
    duration: row.duration,
    vendorId: row.vendorId,
    edited: edited.filter((f) => f !== REMOVED),
    done: row.done,
    doneAt: row.doneAt,
    doneBy: row.doneBy,
    dropped: row.droppedAt !== null,
    removed: edited.includes(REMOVED),
  };
}

function diagramView(row: ProjectDiagram): DiagramView {
  const base = { id: row.id, key: row.key, title: row.title, kind: row.kind as "svg" | "chart", caption: row.caption };
  return row.kind === "svg" ? { ...base, svg: row.source } : { ...base, chart: JSON.parse(row.source) };
}

export function totalsOf(items: ItemView[]): Totals {
  const t: Totals = { materials: 0, equipment: 0, total: 0, spent: 0, unpriced: 0, steps: 0, stepsDone: 0, openQuestions: 0 };
  for (const item of items) {
    if (item.dropped) continue;
    if (item.kind === "step") {
      t.steps++;
      if (item.done) t.stepsDone++;
    } else if (item.kind === "question") {
      if (!item.done) t.openQuestions++;
    } else if (item.cost === null) {
      t.unpriced++;
    } else {
      if (item.kind === "material") t.materials += item.cost;
      else t.equipment += item.cost;
      if (item.done) t.spent += item.cost;
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  t.materials = round(t.materials);
  t.equipment = round(t.equipment);
  t.total = round(t.materials + t.equipment);
  t.spent = round(t.spent);
  return t;
}

function headerView(p: Project, items: ItemView[], dependsOn: number[]) {
  return {
    id: p.id,
    householdId: p.householdId,
    title: p.title,
    summary: p.summary,
    status: p.status as ProjectStatus,
    budget: p.budget,
    targetDate: p.targetDate,
    startDate: p.startDate,
    durationDays: p.durationDays,
    /** From the times of the steps, for a project with no durationDays. */
    estimatedDays: estimateDays(items.filter((i) => i.kind === "step" && !i.dropped)),
    dependsOn,
    notes: p.notes,
    site: siteView(p),
    edited: editedOf(p),
    version: p.version,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function siteView(p: Project) {
  const proposal = readProposal(p.proposal);
  if (!proposal) return null;
  return {
    siteId: proposal.siteId,
    add: proposal.add.map((f) => ({ key: f.key, kind: f.kind, name: f.name })),
    remove: proposal.remove,
    appliedAt: p.proposalAppliedAt,
  };
}

export function findProject(householdId: number, id: number): Project | undefined {
  return db.select().from(projects).where(and(eq(projects.id, id), eq(projects.householdId, householdId))).get();
}

export function listProjects(householdId: number) {
  const rows = db.select().from(projects).where(eq(projects.householdId, householdId)).orderBy(asc(projects.status), asc(projects.title)).all();
  const items = rows.length
    ? db.select().from(projectItems).where(inArray(projectItems.projectId, rows.map((r) => r.id))).all()
    : [];
  const links = dependencyMap(householdId);
  return rows
    .map((p) => {
      const own = items.filter((i) => i.projectId === p.id).map(itemView);
      return { ...headerView(p, own, links.get(p.id) ?? []), totals: totalsOf(own) };
    })
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
}

/** The open projects on a timeline, with the cost (src/lib/schedule.ts). */
export function projectTimeline(householdId: number) {
  return buildSchedule(listProjects(householdId), format(new Date(), "yyyy-MM-dd"));
}

export function projectDetail(householdId: number, id: number) {
  const project = findProject(householdId, id);
  if (!project) return null;
  const items = db
    .select()
    .from(projectItems)
    .where(eq(projectItems.projectId, id))
    .orderBy(asc(projectItems.sortOrder), asc(projectItems.id))
    .all()
    .map(itemView);
  const diagramRows = db.select().from(projectDiagrams).where(eq(projectDiagrams.projectId, id)).orderBy(asc(projectDiagrams.sortOrder)).all();
  const versions = db
    .select({ version: projectVersions.version, note: projectVersions.note, createdAt: projectVersions.createdAt })
    .from(projectVersions)
    .where(eq(projectVersions.projectId, id))
    .orderBy(asc(projectVersions.version))
    .all();
  const byKind = (kind: ItemKind) => items.filter((i) => i.kind === kind);
  return {
    ...headerView(project, items, dependencyMap(householdId).get(id) ?? []),
    materials: byKind("material"),
    equipment: byKind("equipment"),
    steps: byKind("step"),
    questions: byKind("question"),
    diagrams: diagramRows.map(diagramView),
    totals: totalsOf(items),
    versions,
  };
}

export function projectVersion(householdId: number, id: number, version: number) {
  if (!findProject(householdId, id)) return null;
  const row = db
    .select()
    .from(projectVersions)
    .where(and(eq(projectVersions.projectId, id), eq(projectVersions.version, version)))
    .get();
  return row ? { version: row.version, note: row.note, createdAt: row.createdAt, plan: JSON.parse(row.payload) } : undefined;
}
