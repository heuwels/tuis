import PDFDocument from "pdfkit";
import { format, parseISO } from "date-fns";
import type { DiagramView, ItemView, projectDetail } from "@/lib/projects";
import { boldRuns, bySection, parseMarkdown, price, quantityText, SOURCE_LABELS, statusLabel, svgAspect, timelineBars } from "@/lib/projectText";
import { fontPath, imageSize, svgToPng } from "@/lib/site/png";

// The PDF of a project, to print and take outside: the summary, the cost, the
// materials, the equipment, the method and the diagrams on A4 pages.
//
// pdfkit is plain JavaScript, so it runs on amd64 and arm64 alike. A drawing
// goes in as a PNG from resvg, which draws more of SVG than a PDF library does.
// The text flows over the pages. `ensure` keeps together what belongs together.

export type ProjectDetail = NonNullable<ReturnType<typeof projectDetail>>;

/** The site plan with the changes of the project, and a line of text for each change. */
export interface SiteDrawing {
  svg: string;
  note: string;
  changes: string[];
}

type Chart =
  | { type: "bar" | "pie"; unit?: string; data: { label: string; value: number }[] }
  | { type: "timeline"; items: { label: string; start: string; end: string }[] };

const MARGIN = 48;
const PAGE = { width: 595.28, height: 841.89 };
const LEFT = MARGIN;
const WIDTH = PAGE.width - 2 * MARGIN;
const BOTTOM = PAGE.height - 56;
const TICK = 20;

// The light colours of the app (apps/mobile/src/lib/theme.ts), on white paper.
const INK = "#1c1a17";
const SOFT = "#3d3a35";
const MUTED = "#6b665f";
const LINE = "#d5d0c7";
const PALE = "#efece5";
const ACCENT = "#2f5d46";
const PALETTE = [ACCENT, "#b4532a", "#a86a12", "#5b7fa6", "#8a6fb0", "#4f9a94", "#b07a5b", "#77716a"];
/** A ring with more parts than this is hard to read on paper, so it prints as bars. */
const MAX_RING = 12;

const REGULAR = "regular";
const BOLD = "bold";

/** Inter has no emoji and no box to tick. Without this, each one prints as an empty box. */
export function printable(text: string): string {
  return text
    .replace(/\s*(?:\p{Extended_Pictographic}\uFE0F|\p{Emoji_Presentation}|\p{Emoji_Modifier}|[\u26A0\u2610\uFE0E\uFE0F\u200D])/gu, "")
    .replace(/\u2714/g, "\u2713")
    .replace(/\s+/g, " ")
    .trim();
}

const longDate = (iso: string) => format(parseISO(iso.slice(0, 10)), "d MMMM yyyy");
const live = (items: ItemView[]) => items.filter((i) => !i.dropped && !i.removed);

class Pages {
  readonly doc: PDFKit.PDFDocument;
  /** Runs at the top of each new page, for the head of a table that continues. */
  private onPage: (() => void) | null = null;

  constructor(title: string) {
    this.doc = new PDFDocument({
      size: "A4",
      margins: { top: MARGIN, left: MARGIN, right: MARGIN, bottom: PAGE.height - BOTTOM },
      bufferPages: true,
      font: fontPath("Inter-Regular.ttf"),
      lang: "en-AU",
      info: { Title: title, Creator: "Tuis" },
    });
    this.doc.registerFont(REGULAR, fontPath("Inter-Regular.ttf"));
    this.doc.registerFont(BOLD, fontPath("Inter-SemiBold.ttf"));
  }

  /** Start a new page if the next `height` points do not fit on this one. */
  ensure(height: number) {
    if (this.doc.y + height > BOTTOM && this.doc.y > MARGIN + 1) {
      this.doc.addPage();
      this.onPage?.();
    }
  }

  gap(height: number) {
    this.doc.y += height;
  }

  font(size: number, color = INK, name = REGULAR) {
    return this.doc.font(name).fontSize(size).fillColor(color);
  }

  height(text: string, size: number, width: number, name = REGULAR): number {
    return this.doc.font(name).fontSize(size).heightOfString(text, { width });
  }

  /** One text that stays on one page. */
  line(raw: string, { size = 10, color = INK, name = REGULAR, x = LEFT, width = WIDTH }: { size?: number; color?: string; name?: string; x?: number; width?: number } = {}) {
    const text = printable(raw);
    if (!text) return;
    this.ensure(this.height(text, size, width, name));
    this.font(size, color, name).text(text, x, this.doc.y, { width });
  }

  /** Text with **bold** parts. A long text continues on the next page. */
  rich(raw: string, { size = 10, color = SOFT, x = LEFT, width = WIDTH }: { size?: number; color?: string; x?: number; width?: number } = {}) {
    const runs = boldRuns(printable(raw));
    if (runs.length === 0) return;
    // Two lines, so that the first line of a paragraph is not alone at the end of a page.
    this.ensure(Math.min(this.height(runs.map((r) => r.text).join(""), size, width), size * 2.6));
    runs.forEach((r, i) => {
      this.font(size, color, r.bold ? BOLD : REGULAR);
      const options = { width, continued: i < runs.length - 1, lineGap: 1.5 };
      if (i === 0) this.doc.text(r.text, x, this.doc.y, options);
      else this.doc.text(r.text, options);
    });
  }

  markdown(source: string | null | undefined, { size = 10, color = SOFT, x = LEFT, width = WIDTH }: { size?: number; color?: string; x?: number; width?: number } = {}) {
    parseMarkdown(source).forEach((block, i) => {
      if (i) this.gap(5);
      if (block.type === "heading") {
        this.ensure(size * 4);
        this.line(block.text.replace(/\*\*/g, ""), { size: size + 0.5, name: BOLD, x, width });
      } else if (block.type === "paragraph") {
        this.rich(block.text, { size, color, x, width });
      } else {
        const indent = block.ordered ? 18 : 12;
        block.items.forEach((item, j) => {
          if (j) this.gap(2);
          this.ensure(size * 2.6);
          const y = this.doc.y;
          this.font(size, MUTED).text(block.ordered ? `${j + 1}.` : "•", x, y, { lineBreak: false });
          this.doc.y = y;
          this.rich(item, { size, color, x: x + indent, width: width - indent });
        });
      }
    });
  }

  /** The title of a part. `keep` is the height that must follow it on the same page. */
  section(title: string, keep = 60) {
    this.gap(20);
    this.ensure(28 + keep);
    this.line(title, { size: 15, name: BOLD, color: ACCENT });
    this.gap(3);
    this.rule(ACCENT, 1);
    this.gap(8);
  }

  group(title: string, keep = 40) {
    this.ensure(16 + keep);
    this.line(title.toUpperCase(), { size: 8, name: BOLD, color: MUTED });
    this.gap(4);
  }

  rule(color = LINE, width = 0.5) {
    const y = this.doc.y;
    this.doc.moveTo(LEFT, y).lineTo(LEFT + WIDTH, y).lineWidth(width).strokeColor(color).stroke();
  }

  /** A box to tick with a pen. It has a tick if the household ticked the item. */
  tickBox(y: number, done: boolean) {
    this.doc.roundedRect(LEFT + 0.5, y + 0.5, 11, 11, 2).lineWidth(0.9).strokeColor(MUTED).stroke();
    if (done) this.doc.moveTo(LEFT + 3, y + 6.2).lineTo(LEFT + 5.3, y + 8.6).lineTo(LEFT + 9.3, y + 3.6).lineWidth(1.4).strokeColor(ACCENT).stroke();
  }

  /** Draw with a head that comes back on each page that the content reaches. */
  withHead(head: () => void, draw: () => void) {
    head();
    this.onPage = head;
    try {
      draw();
    } finally {
      this.onPage = null;
    }
  }

  finish(title: string): Promise<Buffer> {
    const { doc } = this;
    const { start, count } = doc.bufferedPageRange();
    for (let i = start; i < start + count; i++) {
      doc.switchToPage(i);
      // Text below the margin makes a new page, so the footer has no margin.
      doc.page.margins.bottom = 0;
      const y = PAGE.height - 36;
      const label = `Page ${i - start + 1} of ${count}`;
      this.font(8, MUTED).text(title, LEFT, y, { width: WIDTH - 90, height: 10, ellipsis: true, lineBreak: false });
      this.font(8, MUTED).text(label, LEFT + WIDTH - 80, y, { width: 80, align: "right", lineBreak: false });
    }
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      doc.on("data", (chunk: Buffer) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);
      doc.end();
    });
  }
}

// ─── Materials and equipment ─────────────────────────────────────────────────

const COLUMNS = [
  { title: "Quantity", width: 88 },
  { title: "Price each", width: 66 },
  { title: "Cost", width: 66 },
];
const NAME_WIDTH = WIDTH - TICK - COLUMNS.reduce((sum, c) => sum + c.width, 0) - 10;

function columns(p: Pages, y: number, values: string[], size: number, color: string, name = REGULAR) {
  let x = LEFT + WIDTH - COLUMNS.reduce((sum, c) => sum + c.width, 0);
  values.forEach((value, i) => {
    p.font(size, color, name).text(value, x, y, { width: COLUMNS[i].width - (i < values.length - 1 ? 6 : 0), align: "right" });
    x += COLUMNS[i].width;
  });
}

function itemTable(p: Pages, items: ItemView[], total: string) {
  const head = () => {
    const y = p.doc.y;
    p.font(8, MUTED).text("Item", LEFT + TICK, y, { lineBreak: false });
    columns(p, y, COLUMNS.map((c) => c.title), 8, MUTED);
    p.doc.y = y + 12;
    p.rule();
    p.gap(5);
  };
  p.withHead(head, () => {
    bySection(items).forEach((group, gi) => {
      if (gi) p.gap(6);
      if (group.title) p.group(printable(group.title));
      for (const item of group.items) {
        const name = printable(item.name);
        const quantity = printable(quantityText(item));
        const details = printable([item.kind === "equipment" && item.source ? SOURCE_LABELS[item.source as keyof typeof SOURCE_LABELS] : null, item.supplier, item.priceDate && item.unitPrice !== null ? `price from ${longDate(item.priceDate)}` : null].filter(Boolean).join(" · "));
        const nameHeight = p.height(name, 10, NAME_WIDTH);
        const detailHeight = details ? p.height(details, 8.5, NAME_WIDTH) + 1 : 0;
        const height = Math.max(nameHeight + detailHeight, p.height(quantity || " ", 10, COLUMNS[0].width - 6), 13);
        p.ensure(height + 8);
        const y = p.doc.y;
        p.tickBox(y, item.done);
        p.font(10).text(name, LEFT + TICK, y, { width: NAME_WIDTH });
        if (details) p.font(8.5, MUTED).text(details, LEFT + TICK, y + nameHeight + 1, { width: NAME_WIDTH });
        const free = item.source === "owned" || item.source === "borrow";
        columns(p, y, [quantity, item.unitPrice === null || free ? "" : price(item.unitPrice), item.cost === null ? "No price" : free ? "—" : price(item.cost)], 10, item.cost === null ? MUTED : INK);
        p.doc.y = y + height;
        if (item.body) {
          p.gap(2);
          p.markdown(item.body, { size: 9, color: MUTED, x: LEFT + TICK, width: NAME_WIDTH });
        }
        if (item.url) {
          p.gap(1);
          p.line(item.url, { size: 7.5, color: MUTED, x: LEFT + TICK, width: NAME_WIDTH });
        }
        p.gap(4);
        p.rule(PALE);
        p.gap(5);
      }
    });
    p.ensure(18);
    const y = p.doc.y;
    p.font(10, INK, BOLD).text(total, LEFT, y, { width: WIDTH, align: "right" });
  });
}

// ─── Diagrams ────────────────────────────────────────────────────────────────

const shortDate = (iso: string) => format(parseISO(iso), "d MMM");

function amount(unit: string | undefined) {
  return (n: number) => (unit === "$" ? price(n) : [n.toLocaleString("en-AU", { maximumFractionDigits: 2 }), unit].filter(Boolean).join(" "));
}

function bars(p: Pages, data: { label: string; value: number }[], text: (n: number) => string, x: number, width: number) {
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const labelWidth = Math.min(150, width * 0.34);
  const valueWidth = 76;
  const plot = width - labelWidth - valueWidth - 12;
  for (const d of data) {
    const label = printable(d.label);
    const height = Math.max(p.height(label, 9, labelWidth), 12);
    p.ensure(height + 5);
    const y = p.doc.y;
    p.font(9, SOFT).text(label, x, y, { width: labelWidth });
    const length = (Math.max(0, d.value) / max) * plot;
    if (length > 0) p.doc.rect(x + labelWidth + 6, y, Math.max(1, length), 11).fill(ACCENT);
    p.font(9).text(printable(text(d.value)), x + labelWidth + 12 + length, y, { width: valueWidth });
    p.doc.y = y + height + 5;
  }
}

function ring(p: Pages, data: { label: string; value: number }[], text: (n: number) => string, x: number, width: number) {
  const size = 130;
  const r = size / 2;
  const inner = size * 0.3;
  const parts = data.filter((d) => d.value > 0);
  const total = parts.reduce((sum, d) => sum + d.value, 0);
  const keyX = x + size + 20;
  const keyWidth = width - size - 20 - 14;
  const rows = parts.map((d) => `${printable(d.label)} · ${printable(text(d.value))}`);
  const heights = rows.map((row) => p.height(row, 9, keyWidth) + 4);
  const height = Math.max(size, heights.reduce((a, b) => a + b, 0));
  p.ensure(height);
  const y = p.doc.y;
  const [cx, cy] = [x + r, y + r];
  let at = 0;
  parts.forEach((d, i) => {
    // A full circle needs an arc that stops just before its start.
    const to = at + Math.min((d.value / total) * Math.PI * 2, Math.PI * 2 - 1e-3);
    const point = (radius: number, a: number) => `${(cx + radius * Math.sin(a)).toFixed(3)} ${(cy - radius * Math.cos(a)).toFixed(3)}`;
    const large = to - at > Math.PI ? 1 : 0;
    p.doc.path(`M ${point(r, at)} A ${r} ${r} 0 ${large} 1 ${point(r, to)} L ${point(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${point(inner, at)} Z`).lineWidth(1).fillAndStroke(PALETTE[i % PALETTE.length], "#ffffff");
    at = to;
  });
  p.font(11, INK, BOLD).text(printable(text(Math.round(total * 100) / 100)), cx - inner, cy - 7, { width: inner * 2, align: "center", lineBreak: false });
  let rowY = y + Math.max(0, (size - heights.reduce((a, b) => a + b, 0)) / 2);
  rows.forEach((row, i) => {
    p.doc.rect(keyX, rowY + 2, 8, 8).fill(PALETTE[i % PALETTE.length]);
    p.font(9, SOFT).text(row, keyX + 14, rowY, { width: keyWidth });
    rowY += heights[i];
  });
  p.doc.y = y + height;
}

function timeline(p: Pages, items: { label: string; start: string; end: string }[], x: number, width: number) {
  const t = timelineBars(items);
  const labelWidth = Math.min(150, width * 0.34);
  const dateWidth = 84;
  const plotX = x + labelWidth + 6;
  const plot = width - labelWidth - dateWidth - 12;
  t.bars.forEach((b, i) => {
    const label = printable(b.label);
    const height = Math.max(p.height(label, 9, labelWidth), 12);
    p.ensure(height + 5);
    const y = p.doc.y;
    const { start, end } = items[i];
    p.font(9, SOFT).text(label, x, y, { width: labelWidth });
    p.doc.rect(plotX, y, plot, 11).fill(PALE);
    p.doc.rect(plotX + b.left * plot, y, Math.max(2, b.width * plot), 11).fill(ACCENT);
    p.font(9, MUTED).text(start === end ? shortDate(start) : `${shortDate(start)} – ${shortDate(end)}`, plotX + plot + 6, y, { width: dateWidth });
    p.doc.y = y + height + 5;
  });
}

interface Picture {
  data: Buffer;
  /** Height for each unit of width. */
  aspect: number;
}

/** Draw an SVG at print quality. null if it cannot be drawn: one bad drawing must not stop the PDF. */
async function picture(svg: string): Promise<Picture | null> {
  // A very tall drawing needs more memory than a page is worth.
  if (svgAspect(svg) > 10) return null;
  try {
    const png = await svgToPng(svg, Math.min(1600, 2200 / svgAspect(svg)));
    const size = imageSize(png);
    return size && size.width > 0 && size.height > 0 ? { data: Buffer.from(png), aspect: size.height / size.width } : null;
  } catch (error) {
    console.warn("Tuis left a drawing out of a PDF:", error);
    return null;
  }
}

interface Figure {
  title: string;
  caption: string | null;
  picture?: Picture | null;
  chart?: Chart;
}

function figure(p: Pages, f: Figure, x: number, width: number, maxHeight: number) {
  const title = printable(f.title);
  const caption = printable(f.caption ?? "");
  const titleHeight = p.height(title, 10, width, BOLD) + 5;
  const captionHeight = caption ? p.height(caption, 9, width) + 5 : 0;
  if (f.picture) {
    const w = Math.min(width, maxHeight / f.picture.aspect);
    const h = w * f.picture.aspect;
    p.ensure(titleHeight + h + Math.min(captionHeight, 60));
    p.line(title, { name: BOLD, x, width });
    p.gap(5);
    const y = p.doc.y;
    p.doc.image(f.picture.data, x, y, { width: w, height: h });
    p.doc.rect(x, y, w, h).lineWidth(0.5).strokeColor(LINE).stroke();
    p.doc.y = y + h;
  } else {
    p.ensure(titleHeight + 50);
    p.line(title, { name: BOLD, x, width });
    p.gap(5);
    const c = f.chart;
    if (!c) p.line("Tuis can’t print this diagram. Open the project in the app to see it.", { size: 9, color: MUTED, x, width });
    else if (c.type === "timeline") timeline(p, c.items, x, width);
    else if (c.type === "pie" && c.data.some((d) => d.value > 0) && c.data.length <= MAX_RING) ring(p, c.data, amount(c.unit), x, width);
    else bars(p, c.data, amount(c.unit), x, width);
  }
  if (caption) {
    p.gap(5);
    p.line(caption, { size: 9, color: MUTED, x, width });
  }
}

// ─── The document ────────────────────────────────────────────────────────────

export async function projectPdf(project: ProjectDetail, site: SiteDrawing | null = null, today = new Date()): Promise<Buffer> {
  const title = printable(project.title) || "Project";
  const [materials, equipment, steps, questions] = [project.materials, project.equipment, project.steps, project.questions].map(live);
  const t = project.totals;

  const figures = new Map<string, Figure>();
  for (const d of project.diagrams as DiagramView[]) {
    figures.set(d.key, { title: d.title, caption: d.caption, ...(d.kind === "svg" ? { picture: await picture(d.svg ?? "") } : { chart: d.chart as Chart }) });
  }
  const sitePicture = site ? await picture(site.svg) : null;

  const p = new Pages(title);
  p.line(title, { size: 22, name: BOLD });
  p.gap(4);
  p.line([statusLabel(project.status), project.targetDate ? `Finish by ${longDate(project.targetDate)}` : null, `Printed ${format(today, "d MMMM yyyy")}`].filter(Boolean).join(" · "), { size: 9.5, color: MUTED });

  if (project.summary) {
    p.gap(12);
    p.markdown(project.summary);
  }

  if (materials.length + equipment.length > 0 || project.budget !== null) {
    p.section("Cost", 30);
    p.line(`Estimated cost ${price(t.total)}`, { size: 12, name: BOLD });
    const over = project.budget === null ? 0 : Math.round((t.total - project.budget) * 100) / 100;
    const facts = [
      project.budget === null ? null : `Budget ${price(project.budget)}`,
      project.budget === null ? null : over > 0 ? `${price(over)} over the budget` : `${price(-over)} under the budget`,
      t.spent > 0 ? `${price(t.spent)} bought` : null,
      t.unpriced > 0 ? `${t.unpriced} ${t.unpriced === 1 ? "item" : "items"} with no price` : null,
    ].filter(Boolean);
    if (facts.length) {
      p.gap(2);
      p.line(facts.join(" · "), { size: 9.5, color: MUTED });
    }
  }

  if (questions.length) {
    p.section("Questions");
    for (const q of questions) {
      const name = printable(q.name);
      p.ensure(p.height(name, 10, WIDTH - TICK) + 4);
      p.tickBox(p.doc.y, q.done);
      p.line(name, { x: LEFT + TICK, width: WIDTH - TICK });
      if (q.body) {
        p.gap(2);
        p.markdown(q.body, { size: 9.5, color: MUTED, x: LEFT + TICK, width: WIDTH - TICK });
      }
      p.gap(6);
    }
  }

  if (materials.length) {
    p.section("Materials", 70);
    itemTable(p, materials, `Materials ${price(t.materials)}`);
  }
  if (equipment.length) {
    p.section("Equipment", 70);
    itemTable(p, equipment, `To buy or hire ${price(t.equipment)}`);
  }

  // A diagram prints once: at the first step that needs it, or else under Diagrams.
  const shownAt = new Map<string, number>();
  if (steps.length) {
    p.section("Method");
    let n = 0;
    for (const group of bySection(steps)) {
      if (n) p.gap(4);
      if (group.title) p.group(printable(group.title), 50);
      for (const step of group.items) {
        n++;
        const x = LEFT + TICK;
        const width = WIDTH - TICK;
        const name = `${n}. ${printable(step.name)}`;
        p.ensure(p.height(name, 10.5, width, BOLD) + (step.duration ? 13 : 0) + (step.body ? 28 : 0));
        p.tickBox(p.doc.y, step.done);
        p.line(name, { size: 10.5, name: BOLD, x, width });
        if (step.duration) {
          p.gap(1);
          p.line(step.duration, { size: 9, color: MUTED, x, width });
        }
        if (step.body) {
          p.gap(4);
          p.markdown(step.body, { x, width });
        }
        const f = step.diagramKey ? figures.get(step.diagramKey) : undefined;
        if (f && step.diagramKey) {
          const first = shownAt.get(step.diagramKey);
          p.gap(8);
          if (first) p.line(`See the diagram “${f.title}” at step ${first}.`, { size: 9, color: MUTED, x, width });
          else {
            shownAt.set(step.diagramKey, n);
            figure(p, f, x, width, 300);
          }
        }
        p.gap(12);
      }
    }
  }

  const rest = [...figures].filter(([key]) => !shownAt.has(key)).map(([, f]) => f);
  if (rest.length || site) {
    p.section("Diagrams", 200);
    rest.forEach((f, i) => {
      if (i) p.gap(18);
      figure(p, f, LEFT, WIDTH, 440);
    });
    if (site) {
      if (rest.length) p.gap(18);
      figure(p, { title: "Site plan", caption: site.note, picture: sitePicture }, LEFT, WIDTH, 520);
      for (const change of site.changes) {
        p.gap(2);
        p.line(change, { size: 9.5, color: SOFT });
      }
    }
  }

  if (project.notes) {
    p.section("Your notes", 30);
    p.markdown(project.notes);
  }

  return p.finish(title);
}
