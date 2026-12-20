import {
  bounds,
  centroid,
  metricsOf,
  openingSegment,
  type Feature,
  type Geometry,
  type Point,
} from "./geometry";

// Draw a site as SVG. The app shows this SVG, and the PNG for Claude comes
// from it too, so there is one drawing. Units are millimetres: the viewBox is
// the site, and the line widths and the text scale with the size of the site.

export interface Backdrop {
  /** A data: URI, so that the SVG needs no other file. */
  href: string;
  x: number;
  y: number;
  /** Millimetres for each pixel of the photo. */
  mmPerPx: number;
  widthPx: number;
  heightPx: number;
  rotation: number;
  opacity: number;
}

export interface Proposal {
  /** New features, or new versions of features (the same key). */
  add: Feature[];
  /** Keys of features that the project removes. */
  remove: string[];
}

export interface RenderOptions {
  name?: string | null;
  northDeg?: number | null;
  backdrop?: Backdrop | null;
  proposal?: Proposal | null;
  labels?: boolean;
  sizes?: boolean;
  /** Keys to draw in a strong colour, for example the features of a project. */
  highlight?: string[];
  /** The key of a feature to zoom to, for example "house". */
  focus?: string | null;
  /**
   * Draw outlines with no fill, labelled with the feature keys, so that the
   * photo under the drawing shows through. Use it to check a trace.
   */
  outline?: boolean;
  /**
   * How far the viewer zooms in (1 to 8). Text and lines get smaller by the
   * same factor, so that they keep their size on the screen, as on a map.
   */
  zoom?: number;
  /** Set by renderSite: the features that other features name as parent. */
  parents?: Set<string>;
}

const SURFACE_FILLS: Record<string, string> = {
  lawn: "#dcebd0",
  grass: "#dcebd0",
  garden: "#c9dcb5",
  "garden bed": "#c9dcb5",
  concrete: "#dcdcd8",
  paving: "#cfc6b6",
  pavers: "#cfc6b6",
  deck: "#d9b98c",
  timber: "#d9b98c",
  gravel: "#e5dfd2",
  water: "#cfe3f0",
  pool: "#bcdcf0",
};

const SERVICE_COLOURS: Record<string, string> = {
  water: "#3b7dd8",
  sewer: "#8a5a2b",
  stormwater: "#2a9d8f",
  gas: "#c99a06",
  power: "#c0392b",
  electricity: "#c0392b",
  data: "#7b5ea7",
};

const ORDER: Record<string, number> = {
  surface: 0,
  zone: 1,
  boundary: 2,
  building: 3,
  room: 4,
  wall: 5,
  fence: 6,
  service: 7,
  door: 8,
  window: 8,
  gate: 8,
  tree: 9,
  fixture: 10,
  dimension: 11,
  label: 12,
};

// Inter is the font of the app. The PNG renderer has it as "Inter", the web
// app as "Inter_400Regular". Other systems use their own sans-serif font.
const FONT = "Inter, Inter_400Regular, Helvetica, Arial, sans-serif";

const OUTLINE = "#d6336c";
const PROPOSAL = "#2f7a4f";
const REMOVED = "#b4532a";

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const n = (v: number) => (Math.round(v * 10) / 10).toString();
const pts = (p: Point[]) => p.map(([x, y]) => `${n(x)},${n(y)}`).join(" ");

function sizeText(mm: number): string {
  return mm >= 1000 ? `${Math.round(mm / 10) / 100} m` : `${Math.round(mm)} mm`;
}

function niceLength(target: number): number {
  const steps = [100, 200, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];
  return steps.reduce((best, s) => (Math.abs(s - target) < Math.abs(best - target) ? s : best), steps[0]);
}

interface Style {
  fill: string;
  stroke: string;
  width: number;
  dash?: string;
  opacity?: number;
}

function styleOf(f: Feature, u: number): Style {
  const material = String(f.props.material ?? f.props.surface ?? "").toLowerCase();
  switch (f.kind) {
    case "boundary":
      return { fill: "none", stroke: "#6b6355", width: 2.5 * u, dash: `${8 * u} ${4 * u}` };
    case "building":
      return { fill: "#d8d2c8", stroke: "#5e574b", width: 2 * u };
    case "room":
      return { fill: "#efe9dd", stroke: "#8a8172", width: 1 * u };
    case "surface":
      return { fill: SURFACE_FILLS[material] ?? "#e7e3d7", stroke: "#a49c8c", width: 0.8 * u };
    case "zone":
      return { fill: "#b4532a", stroke: "#b4532a", width: 1.2 * u, dash: `${5 * u} ${4 * u}`, opacity: 0.08 };
    case "wall":
      return { fill: "none", stroke: "#3d382f", width: Number(f.props.thickness) > 0 ? Number(f.props.thickness) : 110 };
    case "fence":
      return { fill: "none", stroke: "#7a5c3e", width: 1.8 * u, dash: `${6 * u} ${2 * u}` };
    case "service": {
      const type = String(f.props.service ?? f.props.type ?? "").toLowerCase();
      return { fill: "none", stroke: SERVICE_COLOURS[type] ?? "#555555", width: 1.6 * u, dash: `${3 * u} ${3 * u}` };
    }
    case "dimension":
      return { fill: "none", stroke: "#3d382f", width: 0.8 * u };
    case "tree":
      return { fill: "#8fb57a", stroke: "#4f6b45", width: 1 * u, opacity: 0.55 };
    default:
      return { fill: "#ffffff", stroke: "#3d382f", width: 1 * u };
  }
}

function attrs(s: Style, extra = ""): string {
  const parts = [`fill="${s.fill}"`, `stroke="${s.stroke}"`, `stroke-width="${n(s.width)}"`];
  if (s.dash) parts.push(`stroke-dasharray="${s.dash}"`);
  if (s.opacity !== undefined && s.fill !== "none") parts.push(`fill-opacity="${s.opacity}"`);
  parts.push('stroke-linejoin="round"', 'stroke-linecap="round"');
  return parts.join(" ") + extra;
}

function textAt(at: Point, lines: string[], u: number, colour = "#2b2721", size = 11): string {
  const fs = size * u;
  return lines
    .map(
      (line, i) =>
        `<text x="${n(at[0])}" y="${n(at[1] + (i - (lines.length - 1) / 2) * fs * 1.25 + fs * 0.35)}" font-size="${n(fs)}" font-family="${FONT}" text-anchor="middle" fill="${colour}" stroke="#ffffff" stroke-width="${n(fs * 0.25)}" paint-order="stroke">${esc(line)}</text>`
    )
    .join("");
}

function drawFeature(f: Feature, hosts: Map<string, Geometry>, u: number, o: RenderOptions, override?: Partial<Style>): string {
  const s = { ...styleOf(f, u), ...override };
  const g = f.geometry;
  const out: string[] = [];
  const label = o.labels !== false;
  const sizes = o.sizes !== false;
  switch (g.type) {
    case "polygon": {
      out.push(`<polygon points="${pts(g.points)}" ${attrs(s)}/>`);
      // A building with rooms in it: the rooms carry the labels.
      if (label && f.kind !== "boundary" && !o.parents?.has(f.key) && (f.name || sizes)) {
        const m = metricsOf(g);
        const full = o.outline
          ? [f.key]
          : [f.name, sizes && f.kind !== "zone" && m.area ? `${m.area} m²` : null].filter((x): x is string => !!x);
        // A label that does not fit in its shape gets smaller, so that small
        // rooms on a large site do not cover each other. A vector can be
        // zoomed, so a small label can still be read. Too small: leave it out.
        const box = bounds([g])!;
        const scaleFor = (lines: string[]) =>
          Math.min(
            1,
            ((box.maxX - box.minX) * 0.9) / (Math.max(...lines.map((l) => l.length)) * 11 * u * 0.58),
            ((box.maxY - box.minY) * 0.9) / (lines.length * 11 * u * 1.25)
          );
        const choice = [full, full.slice(0, 1)].filter((l) => l.length > 0).map((l) => ({ l, k: scaleFor(l) })).find((c) => c.k >= 0.45);
        if (choice) out.push(textAt(centroid(g.points), choice.l, u, override?.stroke ?? "#2b2721", 11 * choice.k));
      }
      if (f.kind === "boundary" && sizes) {
        g.points.forEach((p, i) => {
          const q = g.points[(i + 1) % g.points.length];
          const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
          if (len > 0) out.push(textAt([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [sizeText(len)], u, "#6b6355", 9));
        });
      }
      break;
    }
    case "line": {
      out.push(`<polyline points="${pts(g.points)}" ${attrs({ ...s, fill: "none" })}/>`);
      if (f.kind === "dimension") {
        const [a, b] = [g.points[0], g.points[g.points.length - 1]];
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const tick = 4 * u;
        for (const p of [a, b]) {
          const dx = Math.sin(angle) * tick;
          const dy = -Math.cos(angle) * tick;
          out.push(`<line x1="${n(p[0] - dx)}" y1="${n(p[1] - dy)}" x2="${n(p[0] + dx)}" y2="${n(p[1] + dy)}" stroke="${s.stroke}" stroke-width="${n(s.width)}"/>`);
        }
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        out.push(textAt([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], [f.name ?? sizeText(len)], u, "#2b2721", 10));
      } else if (label && f.name && f.kind !== "wall") {
        const mid = g.points[Math.floor(g.points.length / 2)];
        out.push(textAt(mid, [f.name], u, s.stroke, 9));
      }
      break;
    }
    case "opening": {
      const seg = openingSegment(g, hosts.get(g.host));
      if (!seg) break;
      const [a, b] = seg;
      const hostWidth = hosts.get(g.host)?.type === "line" ? Math.max(2.5 * u, 120) : 3 * u;
      // Clear the host under the opening, then draw the opening.
      out.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#ffffff" stroke-width="${n(hostWidth)}"/>`);
      if (f.kind === "window") {
        out.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#3b7dd8" stroke-width="${n(2 * u)}"/>`);
      } else {
        const colour = override?.stroke ?? (f.kind === "gate" ? "#7a5c3e" : "#3d382f");
        const r = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) + (f.props.swing === "out" ? -Math.PI / 2 : Math.PI / 2);
        const tip: Point = [a[0] + Math.cos(angle) * r, a[1] + Math.sin(angle) * r];
        out.push(`<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(tip[0])}" y2="${n(tip[1])}" stroke="${colour}" stroke-width="${n(1.2 * u)}"/>`);
        out.push(`<path d="M ${n(tip[0])} ${n(tip[1])} A ${n(r)} ${n(r)} 0 0 ${f.props.swing === "out" ? 0 : 1} ${n(b[0])} ${n(b[1])}" fill="none" stroke="${colour}" stroke-width="${n(0.8 * u)}" stroke-dasharray="${n(3 * u)} ${n(2 * u)}"/>`);
      }
      break;
    }
    case "point": {
      if (f.kind === "label") {
        out.push(textAt(g.at, [f.name ?? ""], u, override?.stroke ?? "#2b2721", Number(f.props.size) > 0 ? Number(f.props.size) : 11));
        break;
      }
      if (f.kind === "tree") {
        const r = g.radius ?? 1500;
        out.push(`<circle cx="${n(g.at[0])}" cy="${n(g.at[1])}" r="${n(r)}" ${attrs(s)}/>`);
        out.push(`<circle cx="${n(g.at[0])}" cy="${n(g.at[1])}" r="${n(Math.max(2 * u, r * 0.08))}" fill="${o.outline ? s.stroke : "#6b4f33"}"/>`);
      } else {
        out.push(`<circle cx="${n(g.at[0])}" cy="${n(g.at[1])}" r="${n(g.radius ?? 3.5 * u)}" ${attrs(s)}/>`);
      }
      const text = o.outline ? f.key : f.name;
      if (label && text) {
        // In outline mode the label sits next to the centre, so it is clear which dot it names.
        const at: Point = o.outline ? [g.at[0], g.at[1] - 6 * u] : [g.at[0], g.at[1] - (g.radius ?? 3.5 * u) - 8 * u];
        out.push(textAt(at, [text], u, o.outline ? s.stroke : "#2b2721", 9));
      }
      break;
    }
  }
  return out.join("");
}

function sortByOrder(list: Feature[]): Feature[] {
  return [...list].sort((a, b) => (ORDER[a.kind] ?? 99) - (ORDER[b.kind] ?? 99));
}

/** The SVG of a site, with an optional photo underneath and an optional project proposal on top. */
export function renderSite(features: Feature[], o: RenderOptions = {}): { svg: string; width: number; height: number } {
  const proposal = o.proposal ?? null;
  const geoms = [...features, ...(proposal?.add ?? [])].map((f) => f.geometry);
  const backdropGeoms: Geometry[] = [];
  const b = o.backdrop;
  if (b) {
    const w = b.widthPx * b.mmPerPx;
    const h = b.heightPx * b.mmPerPx;
    const rad = (b.rotation * Math.PI) / 180;
    const corners: Point[] = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map(([x, y]) => [b.x + x * Math.cos(rad) - y * Math.sin(rad), b.y + x * Math.sin(rad) + y * Math.cos(rad)]);
    backdropGeoms.push({ type: "polygon", points: corners });
  }
  // Frame the features: the photo can be much larger than the block. With
  // focus, frame one feature. With no features, frame the photo.
  const focused = o.focus ? [...features, ...(proposal?.add ?? [])].find((f) => f.key === o.focus) : undefined;
  let box = (focused ? bounds([focused.geometry]) : null) ?? bounds(geoms) ?? bounds(backdropGeoms) ?? { minX: 0, minY: 0, maxX: 10_000, maxY: 10_000 };
  if (focused) {
    const grow = Math.max(1500, Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.15);
    box = { minX: box.minX - grow, minY: box.minY - grow, maxX: box.maxX + grow, maxY: box.maxY + grow };
  }
  const spanX = Math.max(box.maxX - box.minX, 1000);
  const spanY = Math.max(box.maxY - box.minY, 1000);
  const pad = Math.max(spanX, spanY) * 0.08;
  const zoom = Math.min(8, Math.max(1, o.zoom ?? 1));
  const u = Math.max(spanX, spanY) / 500 / zoom;
  const header = o.name ? 22 * u : 0;
  const vx = box.minX - pad;
  const vy = box.minY - pad - header;
  const vw = spanX + pad * 2;
  const vh = spanY + pad * 2 + header + 14 * u;

  const all = new Map<string, Feature>(features.map((f) => [f.key, f]));
  const hosts = new Map<string, Geometry>(features.map((f) => [f.key, f.geometry]));
  for (const f of proposal?.add ?? []) hosts.set(f.key, f.geometry);
  const removed = new Set([...(proposal?.remove ?? []), ...(proposal?.add ?? []).filter((f) => all.has(f.key)).map((f) => f.key)]);
  const highlight = new Set(o.highlight ?? []);
  o = { ...o, parents: new Set([...features, ...(proposal?.add ?? [])].map((f) => f.parent).filter((k): k is string => !!k)) };

  const parts: string[] = [];
  parts.push(`<rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(vh)}" fill="#ffffff"/>`);
  if (b) {
    parts.push(
      `<image href="${esc(b.href)}" x="${n(b.x)}" y="${n(b.y)}" width="${n(b.widthPx * b.mmPerPx)}" height="${n(b.heightPx * b.mmPerPx)}" opacity="${b.opacity}" transform="rotate(${n(b.rotation)} ${n(b.x)} ${n(b.y)})" preserveAspectRatio="none"/>`
    );
  }
  // Leave out a feature that is wholly outside the frame, for example far
  // from the focus. resvg fails on a group with opacity that draws nothing.
  const margin = 30 * u;
  const inView = (f: Feature) => {
    const box = bounds([f.geometry]);
    return !box || (box.maxX >= vx - margin && box.minX <= vx + vw + margin && box.maxY >= vy - margin && box.minY <= vy + vh + margin);
  };
  for (const f of sortByOrder(features).filter(inView)) {
    if (removed.has(f.key)) {
      parts.push(`<g opacity="0.85">${drawFeature(f, hosts, u, { ...o, labels: false }, { fill: REMOVED, stroke: REMOVED, dash: `${4 * u} ${3 * u}`, opacity: 0.06 })}</g>`);
      continue;
    }
    if (highlight.has(f.key)) parts.push(drawFeature(f, hosts, u, o, { stroke: PROPOSAL, width: 2.5 * u }));
    else if (o.outline) parts.push(drawFeature(f, hosts, u, o, { fill: "none", stroke: OUTLINE, width: Math.max(1.5 * u, Math.min(styleOf(f, u).width, 2.5 * u)) }));
    else parts.push(`<g${proposal ? ` opacity="${0.75}"` : ""}>${drawFeature(f, hosts, u, o)}</g>`);
  }
  for (const f of sortByOrder(proposal?.add ?? []).filter(inView)) {
    parts.push(drawFeature(f, hosts, u, o, { stroke: PROPOSAL, width: Math.max(2 * u, styleOf(f, u).width), dash: `${6 * u} ${3 * u}`, ...(f.geometry.type === "polygon" ? { opacity: 0.6 } : {}) }));
  }

  // The name, the north arrow and the scale bar. With focus, the features
  // around the frame reach into the margins, so clear the margins first.
  if (focused) {
    parts.push(`<rect x="${n(vx)}" y="${n(vy)}" width="${n(vw)}" height="${n(header + pad * 0.5)}" fill="#ffffff" fill-opacity="0.85"/>`);
    parts.push(`<rect x="${n(vx)}" y="${n(vy + vh - 16 * u)}" width="${n(vw)}" height="${n(16 * u)}" fill="#ffffff" fill-opacity="0.85"/>`);
  }
  if (o.name) parts.push(`<text x="${n(vx + pad * 0.6)}" y="${n(vy + pad * 0.4 + 14 * u)}" font-size="${n(14 * u)}" font-family="${FONT}" fill="#2b2721">${esc(o.name)}</text>`);
  if (o.northDeg !== null && o.northDeg !== undefined) {
    const cx = vx + vw - pad * 0.6 - 8 * u;
    const cy = vy + pad * 0.4 + header + 12 * u;
    const len = 12 * u;
    parts.push(
      `<g transform="rotate(${n(o.northDeg)} ${n(cx)} ${n(cy)})"><path d="M ${n(cx)} ${n(cy - len)} L ${n(cx + len * 0.45)} ${n(cy + len * 0.6)} L ${n(cx)} ${n(cy + len * 0.25)} L ${n(cx - len * 0.45)} ${n(cy + len * 0.6)} Z" fill="#2b2721"/><text x="${n(cx)}" y="${n(cy - len - 4 * u)}" font-size="${n(10 * u)}" font-family="${FONT}" text-anchor="middle" fill="#2b2721">N</text></g>`
    );
  }
  const bar = niceLength(spanX * 0.2);
  const bx = vx + pad * 0.6;
  const by = vy + vh - 8 * u;
  parts.push(
    `<g><line x1="${n(bx)}" y1="${n(by)}" x2="${n(bx + bar)}" y2="${n(by)}" stroke="#2b2721" stroke-width="${n(1.5 * u)}"/><line x1="${n(bx)}" y1="${n(by - 3 * u)}" x2="${n(bx)}" y2="${n(by + 3 * u)}" stroke="#2b2721" stroke-width="${n(1.2 * u)}"/><line x1="${n(bx + bar)}" y1="${n(by - 3 * u)}" x2="${n(bx + bar)}" y2="${n(by + 3 * u)}" stroke="#2b2721" stroke-width="${n(1.2 * u)}"/><text x="${n(bx + bar + 5 * u)}" y="${n(by + 3.5 * u)}" font-size="${n(9 * u)}" font-family="${FONT}" fill="#2b2721">${sizeText(bar)}</text></g>`
  );

  const width = 1000;
  const height = Math.round((width * vh) / vw);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(vx)} ${n(vy)} ${n(vw)} ${n(vh)}" width="${width}" height="${height}">${parts.join("")}</svg>`;
  return { svg, width, height };
}
