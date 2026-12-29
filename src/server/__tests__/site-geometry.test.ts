import { describe, expect, it } from "vitest";
import {
  Invalid,
  bounds,
  metricsOf,
  moveFeature,
  openingSegment,
  parseFeature,
  polygonArea,
  scaleGeometry,
  shapeDistance,
  shapeOf,
  type Geometry,
} from "@/lib/site/geometry";
import { renderSite } from "@/lib/site/render";
import { imageSize, svgToPng } from "@/lib/site/png";

const square = (x: number, y: number, w: number, h: number): Geometry => ({
  type: "polygon",
  points: [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ],
});

describe("site geometry", () => {
  it("measures areas, perimeters and sides", () => {
    expect(polygonArea((square(0, 0, 4000, 3000) as { points: [number, number][] }).points)).toBe(12_000_000);
    expect(metricsOf(square(0, 0, 4000, 3000))).toEqual({ area: 12, perimeter: 14, sides: [4000, 3000, 4000, 3000] });
    expect(metricsOf({ type: "line", points: [[0, 0], [3000, 4000], [3000, 6000]] })).toEqual({ length: 7, sides: [5000, 2000] });
  });

  it("finds the gap between shapes, and 0 when they touch or overlap", () => {
    const a = shapeOf(square(0, 0, 1000, 1000))!;
    const b = shapeOf(square(3000, 0, 1000, 1000))!;
    const inside = shapeOf(square(200, 200, 100, 100))!;
    const crossing = shapeOf({ type: "line", points: [[-500, 500], [1500, 500]] })!;
    expect(shapeDistance(a, b)).toBe(2000);
    expect(shapeDistance(a, inside)).toBe(0);
    expect(shapeDistance(a, crossing)).toBe(0);
    // A tree's canopy counts.
    const tree = shapeOf({ type: "point", at: [3000, 500], radius: 500 })!;
    expect(shapeDistance(a, tree)).toBe(1500);
  });

  it("puts an opening on its host, around corners too", () => {
    const wall: Geometry = { type: "line", points: [[0, 0], [5000, 0], [5000, 5000]] };
    expect(openingSegment({ type: "opening", host: "w", offset: 1000, width: 900 }, wall)).toEqual([[1000, 0], [1900, 0]]);
    expect(openingSegment({ type: "opening", host: "w", offset: 5500, width: 1000 }, wall)).toEqual([[5000, 500], [5000, 1500]]);
    expect(openingSegment({ type: "opening", host: "w", offset: 0, width: 1 }, undefined)).toBeNull();
  });

  it("checks features and rounds to whole millimetres", () => {
    const f = parseFeature({ key: "shed", kind: "building", geometry: { points: [[0, 0], [2400.4, 0], [2400, 1800], [0, 1800], [0, 0]] } }, "f");
    expect(f.accuracy).toBe("guessed");
    expect(f.geometry).toEqual({ type: "polygon", points: [[0, 0], [2400, 0], [2400, 1800], [0, 1800]] });
    expect(() => parseFeature({ key: "Shed!", kind: "building", geometry: {} }, "f")).toThrow(Invalid);
    expect(() => parseFeature({ key: "a", kind: "castle", geometry: {} }, "f")).toThrow(/kind/);
    expect(() => parseFeature({ key: "a", kind: "building", geometry: { points: [[0, 0], [1, 1]] } }, "f")).toThrow(/at least 3/);
    expect(() => parseFeature({ key: "a", kind: "tree", geometry: { at: [0, "x"] } }, "f")).toThrow(/number/);
    expect(() => parseFeature({ key: "a", kind: "tree", geometry: { at: [0, 2_000_000] } }, "f")).toThrow(/1 km/);
    expect(() => parseFeature({ key: "a", kind: "door", geometry: { host: "w", offset: 0, width: 0 } }, "f")).toThrow(/width/);
    expect(() => parseFeature({ key: "a", kind: "tree", geometry: { at: [0, 0] }, props: { x: { y: 1 } } }, "f")).toThrow(/props/);
  });

  it("scales a geometry and finds the bounds", () => {
    expect(scaleGeometry(square(0, 0, 1000, 500), 2)).toEqual(square(0, 0, 2000, 1000));
    expect(scaleGeometry({ type: "opening", host: "w", offset: 100, width: 900 }, 1.5)).toEqual({ type: "opening", host: "w", offset: 150, width: 1350 });
    expect(bounds([square(-100, 0, 100, 100), { type: "point", at: [500, 500], radius: 50 }])).toEqual({ minX: -100, minY: 0, maxX: 550, maxY: 550 });
  });
});

describe("site drawing", () => {
  const features = [
    parseFeature({ key: "block", kind: "boundary", geometry: { points: [[0, 0], [15000, 0], [15000, 40000], [0, 40000]] } }, "f"),
    parseFeature({ key: "house", kind: "building", name: "House", geometry: { points: [[2000, 6000], [13000, 6000], [13000, 20000], [2000, 20000]] } }, "f"),
    parseFeature({ key: "shed", kind: "building", name: "Shed & tools", geometry: { points: [[1000, 26000], [9000, 26000], [9000, 30000], [1000, 30000]] } }, "f"),
  ];

  it("draws an SVG with sizes, and escapes names", () => {
    const { svg, width, height } = renderSite(features, { name: "12 <Smith> St", northDeg: 15 });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("12 &lt;Smith&gt; St");
    expect(svg).toContain("Shed &amp; tools");
    expect(svg).toContain("154 m²");
    expect(svg).toContain(">15 m<");
    expect(width).toBe(1000);
    expect(height).toBeGreaterThan(width);
  });

  it("draws a proposal over the site", () => {
    const patio = parseFeature({ key: "patio", kind: "surface", name: "Patio", geometry: { points: [[5000, 21000], [9000, 21000], [9000, 24000], [5000, 24000]] } }, "f");
    const { svg } = renderSite(features, { proposal: { add: [patio], remove: ["shed"] } });
    expect(svg).toContain("#2f7a4f");
    expect(svg).toContain("#b4532a");
    expect(svg).toContain("Patio");
  });

  it("shrinks a label that does not fit, leaves out one that is too small, and leaves out the label of a building with rooms", () => {
    const room = (key: string, name: string, x1: number) =>
      parseFeature({ key, kind: "room", name, parent: "house", geometry: { points: [[2000, 6000], [x1, 6000], [x1, 9000], [2000, 9000]] } }, "f");
    const { svg } = renderSite([...features, room("wc", "Toilet next to the laundry", 2900), room("bed", "Bedroom", 5000)]);
    expect(svg).not.toContain("Toilet next to the laundry");
    expect(svg).not.toContain(">House<");
    const size = (text: string) => Number(svg.match(new RegExp(`font-size="([0-9.]+)"[^>]*>${text}<`))![1]);
    expect(size("Bedroom")).toBeLessThan(size("Shed &amp; tools"));
    expect(size("Bedroom")).toBeGreaterThan(0);
  });

  it("keeps the text size on the screen at each zoom", () => {
    const size = (svg: string) => Number(svg.match(/font-size="([0-9.]+)"[^>]*>House</)![1]);
    const one = renderSite(features).svg;
    const four = renderSite(features, { zoom: 4 }).svg;
    expect(size(four)).toBeCloseTo(size(one) / 4, 0);
    expect(renderSite(features, { zoom: 40 }).svg).toBe(renderSite(features, { zoom: 8 }).svg);
  });

  it("draws outlines with keys in outline mode", () => {
    const { svg } = renderSite(features, { outline: true });
    expect(svg).toContain(">shed<");
    expect(svg).not.toContain("Shed &amp; tools");
    expect(svg).not.toContain('fill="#d8d2c8"');
    expect(svg).toContain('stroke="#d6336c"');
  });

  it("zooms to one feature with focus, and frames the features, not the photo", () => {
    const viewBox = (svg: string) => svg.match(/viewBox="([^"]+)"/)![1].split(" ").map(Number);
    const all = viewBox(renderSite(features).svg);
    const shed = viewBox(renderSite(features, { focus: "shed" }).svg);
    expect(shed[2]).toBeLessThan(all[2] * 0.75);
    expect(shed[3]).toBeLessThan(all[3] / 3);
    const photo = { href: "data:image/png;base64,AAAA", x: -50_000, y: -50_000, mmPerPx: 100, widthPx: 1000, heightPx: 1000, rotation: 0, opacity: 0.5 };
    expect(viewBox(renderSite(features, { backdrop: photo }).svg)[2]).toBe(all[2]);
  });

  it("makes a PNG with focus and a proposal, when other features are far outside the frame", async () => {
    const far = parseFeature({ key: "gum", kind: "tree", geometry: { at: [14000, 39000], radius: 1500 } }, "f");
    const { svg } = renderSite([...features, far], { focus: "shed", proposal: { add: [], remove: [] } });
    expect(svg).not.toContain('cx="14000"');
    const png = await svgToPng(svg, 600);
    expect(imageSize(png)).toMatchObject({ width: 600, type: "png" });
  });

  it("makes a PNG from the SVG", async () => {
    const png = await svgToPng(renderSite(features, { name: "Home" }).svg, 600);
    expect(imageSize(png)).toMatchObject({ width: 600, type: "png" });
  });
});

describe("moveFeature", () => {
  const f = (raw: Record<string, unknown>) => parseFeature(raw, "f");
  const list = [
    f({ key: "house", kind: "building", geometry: square(0, 0, 10_000, 8000) }),
    f({ key: "room", kind: "room", parent: "house", geometry: square(0, 0, 4000, 4000) }),
    f({ key: "sink", kind: "fixture", parent: "room", geometry: { at: [500, 500] } }),
    f({ key: "door", kind: "door", parent: "house", geometry: { host: "house", offset: 1000, width: 900 } }),
    f({ key: "gum", kind: "tree", geometry: { at: [20_000, 0], radius: 2000 } }),
  ];

  it("takes the features inside it, and leaves the openings on their host", () => {
    const moved = moveFeature(list, "house", 100, -50);
    expect(moved.map((m) => m.key)).toEqual(["house", "room", "sink"]);
    expect(moved[1].geometry).toEqual(square(100, -50, 4000, 4000));
    expect(moved[2].geometry).toEqual({ type: "point", at: [600, 450] });
    expect(list[2].geometry).toEqual({ type: "point", at: [500, 500] });
  });

  it("keeps the size of a tree", () => {
    expect(moveFeature(list, "gum", 10.4, 5)).toMatchObject([{ geometry: { at: [20_010, 5], radius: 2000 } }]);
  });

  it("slides an opening along its host, around a corner too, and stops at the end", () => {
    const offset = (dx: number, dy: number) => (moveFeature(list, "door", dx, dy)[0]?.geometry as { offset: number } | undefined)?.offset;
    expect(offset(700, 300)).toBe(1700);
    expect(offset(8550, 2000)).toBe(11_550);
    expect(offset(-3000, -100)).toBe(0);
    expect(offset(0, 50)).toBeUndefined();
  });

  it("does nothing with no move or no feature", () => {
    expect(moveFeature(list, "gum", 0, 0)).toEqual([]);
    expect(moveFeature(list, "gone", 1, 1)).toEqual([]);
  });
});

describe("the app's copies", () => {
  it("match the server files, so that the demo draws the same", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const root = path.resolve(__dirname, "..", "..", "..");
    for (const file of ["geometry.ts", "render.ts"]) {
      const server = fs.readFileSync(path.join(root, "src/lib/site", file), "utf8");
      const app = fs.readFileSync(path.join(root, "apps/mobile/src/lib/site", file), "utf8");
      expect(app, `apps/mobile/src/lib/site/${file} differs from src/lib/site/${file}`).toBe(server);
    }
  });
});
