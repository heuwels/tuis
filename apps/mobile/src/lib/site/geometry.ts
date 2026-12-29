// The site model: the land and the house as shapes in millimetres.
//
// The origin is a corner of the block. x runs along one boundary and y points
// into the block, so the drawing has y down, like a screen. A site is a list of
// features. Each feature has a key that Claude chooses, for example "shed".

export type Point = [number, number];

export const AREA_KINDS = ["boundary", "building", "room", "surface", "zone"] as const;
export const LINE_KINDS = ["wall", "fence", "service", "dimension"] as const;
export const OPENING_KINDS = ["door", "window", "gate"] as const;
export const POINT_KINDS = ["tree", "fixture", "label"] as const;
export const FEATURE_KINDS = [...AREA_KINDS, ...LINE_KINDS, ...OPENING_KINDS, ...POINT_KINDS] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];
export const ACCURACIES = ["measured", "traced", "guessed"] as const;
export type Accuracy = (typeof ACCURACIES)[number];

export type Geometry =
  | { type: "polygon"; points: Point[] }
  | { type: "line"; points: Point[] }
  | { type: "opening"; host: string; offset: number; width: number }
  | { type: "point"; at: Point; radius?: number };

export interface Feature {
  key: string;
  kind: FeatureKind;
  name: string | null;
  geometry: Geometry;
  parent: string | null;
  accuracy: Accuracy;
  props: Record<string, string | number | boolean | null>;
  notes: string | null;
}

export const LIMIT_MM = 1_000_000; // 1 km from the origin
export const MAX_FEATURES = 2000;
const KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;

export function geometryType(kind: FeatureKind): Geometry["type"] {
  if ((AREA_KINDS as readonly string[]).includes(kind)) return "polygon";
  if ((LINE_KINDS as readonly string[]).includes(kind)) return "line";
  if ((OPENING_KINDS as readonly string[]).includes(kind)) return "opening";
  return "point";
}

export function isKey(value: unknown): value is string {
  return typeof value === "string" && KEY.test(value);
}

// ─── Checks ────────────────────────────────────────────────────────────────

export class Invalid extends Error {}

function coord(value: unknown, label: string): number {
  const n = Number(value);
  if (typeof value === "boolean" || value === null || value === "" || !Number.isFinite(n)) throw new Invalid(`${label} must be a number of millimetres`);
  if (Math.abs(n) > LIMIT_MM) throw new Invalid(`${label} is more than 1 km from the origin`);
  return Math.round(n);
}

function point(value: unknown, label: string): Point {
  if (!Array.isArray(value) || value.length !== 2) throw new Invalid(`${label} must be [x, y] in millimetres`);
  return [coord(value[0], `${label}[0]`), coord(value[1], `${label}[1]`)];
}

function points(value: unknown, label: string, min: number): Point[] {
  if (!Array.isArray(value) || value.length < min) throw new Invalid(`${label} must be a list of at least ${min} points`);
  if (value.length > 500) throw new Invalid(`${label} can have 500 points at most`);
  const list = value.map((p, i) => point(p, `${label}[${i}]`));
  // A polygon that repeats its first point at the end: drop the repeat.
  if (min >= 3 && list.length > 3) {
    const [a, b] = [list[0], list[list.length - 1]];
    if (a[0] === b[0] && a[1] === b[1]) list.pop();
  }
  return list;
}

function text(value: unknown, label: string, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Invalid(`${label} must be text`);
  const s = value.trim();
  if (s.length > max) throw new Invalid(`${label} can have ${max} characters at most`);
  return s || null;
}

/** Check a geometry for a kind. Accepts { points }, { at, radius } or { host, offset, width }. */
export function parseGeometry(kind: FeatureKind, value: unknown, label: string): Geometry {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Invalid(`${label} must be an object`);
  const g = value as Record<string, unknown>;
  const type = geometryType(kind);
  switch (type) {
    case "polygon":
      return { type, points: points(g.points, `${label}.points`, 3) };
    case "line":
      return { type, points: points(g.points, `${label}.points`, 2) };
    case "opening": {
      if (!isKey(g.host)) throw new Invalid(`${label}.host must be the key of a wall, a fence or an area`);
      const offset = coord(g.offset, `${label}.offset`);
      const width = coord(g.width, `${label}.width`);
      if (offset < 0 || width <= 0) throw new Invalid(`${label} needs an offset of 0 or more and a width of more than 0`);
      return { type, host: g.host, offset, width };
    }
    case "point": {
      const at = point(g.at, `${label}.at`);
      if (g.radius === undefined || g.radius === null) return { type, at };
      const radius = coord(g.radius, `${label}.radius`);
      if (radius < 0) throw new Invalid(`${label}.radius must be 0 or more`);
      return { type, at, radius };
    }
  }
}

function props(value: unknown, label: string): Feature["props"] {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new Invalid(`${label} must be an object`);
  const out: Feature["props"] = {};
  for (const [k, v] of Object.entries(value)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k)) throw new Invalid(`${label}.${k} is not a valid name`);
    if (v !== null && !["string", "number", "boolean"].includes(typeof v)) throw new Invalid(`${label}.${k} must be text, a number, true, false or null`);
    if (typeof v === "string" && v.length > 500) throw new Invalid(`${label}.${k} can have 500 characters at most`);
    out[k] = v as string | number | boolean | null;
  }
  if (JSON.stringify(out).length > 4000) throw new Invalid(`${label} is too large`);
  return out;
}

export function parseFeature(value: unknown, label: string): Feature {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Invalid(`${label} must be an object`);
  const f = value as Record<string, unknown>;
  if (!isKey(f.key)) throw new Invalid(`${label}.key must be lowercase letters, digits, '.', '_' or '-'`);
  if (!(FEATURE_KINDS as readonly unknown[]).includes(f.kind)) throw new Invalid(`${label}.kind must be one of ${FEATURE_KINDS.join(", ")}`);
  const kind = f.kind as FeatureKind;
  const accuracy = f.accuracy === undefined ? "guessed" : f.accuracy;
  if (!(ACCURACIES as readonly unknown[]).includes(accuracy)) throw new Invalid(`${label}.accuracy must be measured, traced or guessed`);
  if (f.parent !== undefined && f.parent !== null && !isKey(f.parent)) throw new Invalid(`${label}.parent must be a feature key`);
  if (f.parent === f.key) throw new Invalid(`${label} cannot be its own parent`);
  return {
    key: f.key,
    kind,
    name: text(f.name, `${label}.name`, 100),
    geometry: parseGeometry(kind, f.geometry, `${label}.geometry`),
    parent: (f.parent as string | undefined) ?? null,
    accuracy: accuracy as Accuracy,
    props: props(f.props, `${label}.props`),
    notes: text(f.notes, `${label}.notes`, 2000),
  };
}

// ─── Measures ──────────────────────────────────────────────────────────────

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function pathLength(pts: Point[], closed: boolean): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += dist(pts[i - 1], pts[i]);
  if (closed && pts.length > 2) total += dist(pts[pts.length - 1], pts[0]);
  return total;
}

/** The area of a polygon in square millimetres. */
export function polygonArea(pts: Point[]): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function centroid(pts: Point[]): Point {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    const cross = x1 * y2 - x2 * y1;
    a += cross;
    cx += (x1 + x2) * cross;
    cy += (y1 + y2) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    const n = pts.length;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }
  return [cx / (3 * a), cy / (3 * a)];
}

/** The point at a distance along a path, and the direction of the path there. */
export function alongPath(pts: Point[], closed: boolean, offset: number): { at: Point; angle: number } | null {
  const path = closed ? [...pts, pts[0]] : pts;
  let left = offset;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const len = dist(a, b);
    if (left <= len || i === path.length - 1) {
      const t = len === 0 ? 0 : Math.min(1, left / len);
      return { at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], angle: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    left -= len;
  }
  return null;
}

/** The line segment of an opening on its host, or null when the host is missing. */
export function openingSegment(g: Extract<Geometry, { type: "opening" }>, host: Geometry | undefined): [Point, Point] | null {
  if (!host || (host.type !== "line" && host.type !== "polygon")) return null;
  const closed = host.type === "polygon";
  const start = alongPath(host.points, closed, g.offset);
  const end = alongPath(host.points, closed, g.offset + g.width);
  return start && end ? [start.at, end.at] : null;
}

function pointSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}

function cross(o: Point, a: Point, b: Point) {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function insidePolygon(p: Point, pts: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** A shape for measuring: its segments, its points, and the polygon if it has one. */
export interface Shape {
  segments: [Point, Point][];
  points: Point[];
  polygon?: Point[];
  radius?: number;
}

export function shapeOf(g: Geometry, host?: Geometry): Shape | null {
  switch (g.type) {
    case "polygon": {
      const segs = g.points.map((p, i) => [p, g.points[(i + 1) % g.points.length]] as [Point, Point]);
      return { segments: segs, points: g.points, polygon: g.points };
    }
    case "line": {
      const segs = g.points.slice(1).map((p, i) => [g.points[i], p] as [Point, Point]);
      return { segments: segs, points: g.points };
    }
    case "point":
      return { segments: [], points: [g.at], radius: g.radius };
    case "opening": {
      const seg = openingSegment(g, host);
      return seg ? { segments: [seg], points: seg } : null;
    }
  }
}

/** The shortest distance between two shapes, in millimetres. 0 when they touch or overlap. */
export function shapeDistance(a: Shape, b: Shape): number {
  for (const [p, q] of a.segments) for (const [r, s] of b.segments) if (segmentsCross(p, q, r, s)) return 0;
  if (a.polygon && b.points.some((p) => insidePolygon(p, a.polygon!))) return 0;
  if (b.polygon && a.points.some((p) => insidePolygon(p, b.polygon!))) return 0;
  let best = Infinity;
  const pointToShape = (p: Point, s: Shape) => {
    let d = Infinity;
    for (const [x, y] of s.segments) d = Math.min(d, pointSegment(p, x, y));
    if (s.segments.length === 0) for (const q of s.points) d = Math.min(d, dist(p, q));
    return d;
  };
  for (const p of a.points) best = Math.min(best, pointToShape(p, b));
  for (const p of b.points) best = Math.min(best, pointToShape(p, a));
  best -= (a.radius ?? 0) + (b.radius ?? 0);
  return Math.max(0, best);
}

export interface Metrics {
  /** Square metres, for an area. */
  area?: number;
  /** Metres around an area, or along a line. */
  perimeter?: number;
  length?: number;
  /** Metres, for an opening. */
  width?: number;
  /** Lengths of each side of an area or each part of a line, in millimetres. */
  sides?: number[];
}

const metres = (mm: number) => Math.round(mm / 10) / 100;

export function metricsOf(g: Geometry): Metrics {
  switch (g.type) {
    case "polygon": {
      const sides = g.points.map((p, i) => Math.round(dist(p, g.points[(i + 1) % g.points.length])));
      return { area: Math.round(polygonArea(g.points) / 10_000) / 100, perimeter: metres(pathLength(g.points, true)), sides };
    }
    case "line": {
      const sides = g.points.slice(1).map((p, i) => Math.round(dist(g.points[i], p)));
      return { length: metres(pathLength(g.points, false)), sides };
    }
    case "opening":
      return { width: metres(g.width) };
    case "point":
      return {};
  }
}

/** Scale a geometry about the origin. */
export function scaleGeometry(g: Geometry, factor: number): Geometry {
  const s = (n: number) => Math.round(n * factor);
  switch (g.type) {
    case "polygon":
    case "line":
      return { ...g, points: g.points.map(([x, y]) => [s(x), s(y)] as Point) };
    case "opening":
      return { ...g, offset: s(g.offset), width: s(g.width) };
    case "point":
      return g.radius === undefined ? { ...g, at: [s(g.at[0]), s(g.at[1])] } : { ...g, at: [s(g.at[0]), s(g.at[1])], radius: s(g.radius) };
  }
}

/** The distance along a path to its nearest place to a point. */
export function offsetOnPath(pts: Point[], closed: boolean, p: Point): number {
  const path = closed ? [...pts, pts[0]] : pts;
  let best = { gap: Infinity, offset: 0 };
  let done = 0;
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const len = dist(a, b);
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len)));
    const gap = dist(p, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    if (gap < best.gap) best = { gap, offset: done + len * t };
    done += len;
  }
  return best.offset;
}

/**
 * Move a feature by dx and dy, with the features inside it (its children and
 * their children). An opening slides along its host instead. Openings follow
 * their host, because they have no position of their own. Returns the new
 * versions of the features that change.
 */
export function moveFeature(features: Feature[], key: string, dx: number, dy: number): Feature[] {
  const feature = features.find((f) => f.key === key);
  if (!feature || (dx === 0 && dy === 0)) return [];
  const g = feature.geometry;
  if (g.type === "opening") {
    const host = features.find((f) => f.key === g.host)?.geometry;
    if (!host || (host.type !== "line" && host.type !== "polygon")) return [];
    const closed = host.type === "polygon";
    const middle = alongPath(host.points, closed, g.offset + g.width / 2);
    if (!middle) return [];
    const along = offsetOnPath(host.points, closed, [middle.at[0] + dx, middle.at[1] + dy]);
    const last = Math.max(0, Math.floor(pathLength(host.points, closed) - g.width));
    const offset = Math.max(0, Math.min(last, Math.round(along - g.width / 2)));
    return offset === g.offset ? [] : [{ ...feature, geometry: { ...g, offset } }];
  }
  const keys = new Set([key]);
  for (let size = 0; size !== keys.size; ) {
    size = keys.size;
    for (const f of features) if (f.parent && keys.has(f.parent)) keys.add(f.key);
  }
  const shift = ([x, y]: Point): Point => [Math.round(x + dx), Math.round(y + dy)];
  return features.flatMap((f): Feature[] => {
    const shape = f.geometry;
    if (!keys.has(f.key) || shape.type === "opening") return [];
    if (shape.type === "point") return [{ ...f, geometry: { ...shape, at: shift(shape.at) } }];
    return [{ ...f, geometry: { ...shape, points: shape.points.map(shift) } }];
  });
}

/** The corners of the box around some geometries. Openings are on their hosts, so they add nothing. */
export function bounds(geometries: Geometry[]): { minX: number; minY: number; maxX: number; maxY: number } | null {
  let box: { minX: number; minY: number; maxX: number; maxY: number } | null = null;
  const add = (x: number, y: number, r = 0) => {
    if (!box) box = { minX: x - r, minY: y - r, maxX: x + r, maxY: y + r };
    else {
      box.minX = Math.min(box.minX, x - r);
      box.minY = Math.min(box.minY, y - r);
      box.maxX = Math.max(box.maxX, x + r);
      box.maxY = Math.max(box.maxY, y + r);
    }
  };
  for (const g of geometries) {
    if (g.type === "polygon" || g.type === "line") for (const [x, y] of g.points) add(x, y);
    else if (g.type === "point") add(g.at[0], g.at[1], g.radius ?? 0);
  }
  return box;
}
