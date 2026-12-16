import { describe, it, expect } from "vitest";
import { calculateNextDue } from "@/lib/tasks/next-due";

const base = new Date(2026, 0, 15); // 15 Jan 2026

describe("calculateNextDue", () => {
  it.each([
    ["Daily", "2026-01-16"],
    ["Twice-Weekly", "2026-01-18"],
    ["Weekly", "2026-01-22"],
    ["Weekly (Ad-hoc)", "2026-01-22"],
    ["Bi-Weekly", "2026-01-29"],
    ["fortnightly", "2026-01-29"],
    ["Monthly", "2026-02-15"],
    ["Quarterly", "2026-04-15"],
    ["Bi-Annually", "2026-07-15"],
    ["Annual", "2027-01-15"],
    ["annually", "2027-01-15"],
  ])("%s advances to %s", (frequency, expected) => {
    expect(calculateNextDue(frequency, base)).toBe(expected);
  });

  it("returns null for ad-hoc and unknown frequencies", () => {
    expect(calculateNextDue("Ad-hoc", base)).toBeNull();
    expect(calculateNextDue("sometimes", base)).toBeNull();
  });

  it("ignores case and outer spaces", () => {
    expect(calculateNextDue("  BI-WEEKLY ", base)).toBe("2026-01-29");
  });
});
