import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { per100km, tankSpans, type Fill } from "@/lib/fuel";

const fill = (id: number, odometer: number, litres: number, isFullTank = 1): Fill => ({ id, date: `2026-01-${String(id).padStart(2, "0")}`, odometer, litres, isFullTank });
const spans = (fills: Fill[]) => tankSpans(fills).map((s) => [s.fill.id, s.distance, s.litres]);

describe("tankSpans", () => {
  it("goes from full tank to full tank", () => {
    expect(spans([fill(1, 1000, 40), fill(2, 1500, 35), fill(3, 2100, 45)])).toEqual([[2, 500, 35], [3, 600, 45]]);
    expect(per100km(35, 500)).toBeCloseTo(7);
  });

  it("adds each part fill to the next full tank", () => {
    expect(spans([fill(1, 1000, 40), fill(2, 1200, 10, 0), fill(3, 1400, 15, 0), fill(4, 1600, 23)])).toEqual([[4, 600, 48]]);
  });

  it("leaves out the fuel before the first full tank and after the last one", () => {
    expect(spans([fill(1, 900, 20, 0), fill(2, 1000, 40), fill(3, 1500, 35), fill(4, 1700, 12, 0)])).toEqual([[3, 500, 35]]);
  });

  it("does not depend on the order of the input, and gives nothing for no distance", () => {
    expect(spans([fill(2, 1500, 35), fill(1, 1000, 40)])).toEqual([[2, 500, 35]]);
    expect(spans([fill(1, 1000, 40), fill(2, 1000, 5)])).toEqual([]);
  });

  it("is the same file in the app", () => {
    const root = path.resolve(__dirname, "..", "..", "..");
    expect(fs.readFileSync(path.join(root, "apps/mobile/src/lib/fuel.ts"), "utf8")).toBe(fs.readFileSync(path.join(root, "src/lib/fuel.ts"), "utf8"));
  });
});
