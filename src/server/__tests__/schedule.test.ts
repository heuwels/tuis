import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { buildSchedule, durationHours, estimateDays, projectsBefore, type ScheduleInput } from "@/lib/schedule";

const TODAY = "2027-01-04";
const project = (id: number, values: Partial<ScheduleInput> = {}): ScheduleInput => ({
  id,
  title: `Project ${id}`,
  status: "planning",
  budget: null,
  targetDate: null,
  startDate: null,
  durationDays: null,
  estimatedDays: null,
  dependsOn: [],
  totals: { total: 0, spent: 0, unpriced: 0 },
  ...values,
});
const dates = (projects: ScheduleInput[]) => buildSchedule(projects, TODAY).projects.map((p) => [p.id, p.start, p.end]);

describe("durations", () => {
  it("reads the times that people write", () => {
    const cases: [string, number | null][] = [
      ["2 h", 2],
      ["1.5 hours", 1.5],
      ["15 min", 0.25],
      ["1 h 30 min", 1.5],
      ["half a day", 4],
      ["half an hour", 0.5],
      ["full day", 8],
      ["a full day", 8],
      ["all day", 8],
      ["a day", 8],
      ["1-2 days", 16],
      ["2 to 3 hours", 3],
      ["1 week", 56],
      ["until it is dry", null],
      ["2 people", null],
    ];
    for (const [text, hours] of cases) expect([text, durationHours(text)]).toEqual([text, hours]);
    expect(durationHours(null)).toBeNull();
  });

  it("adds up the steps at 8 hours a day", () => {
    expect(estimateDays([{ duration: "half a day" }, { duration: "4 h" }])).toBe(1);
    expect(estimateDays([{ duration: "full day" }, { duration: "15 min" }, { duration: null }])).toBe(2);
    expect(estimateDays([{ duration: "soon" }])).toBeNull();
  });
});

describe("buildSchedule", () => {
  it("starts a project on the day after the last project that it waits for", () => {
    expect(dates([project(3, { dependsOn: [1, 2] }), project(1, { durationDays: 3 }), project(2, { estimatedDays: 5 })])).toEqual([
      [1, "2027-01-04", "2027-01-06"],
      [2, "2027-01-04", "2027-01-08"],
      [3, "2027-01-09", "2027-01-09"],
    ]);
  });

  it("uses the start date, and says when an earlier project moves it", () => {
    const { projects } = buildSchedule([project(1, { startDate: "2027-01-10", durationDays: 5 }), project(2, { dependsOn: [1], startDate: "2027-01-12" }), project(3, { dependsOn: [1], startDate: "2027-02-01" })], TODAY);
    expect(projects.map((p) => [p.start, p.movedFrom])).toEqual([
      ["2027-01-10", null],
      ["2027-01-15", "2027-01-12"],
      ["2027-02-01", null],
    ]);
  });

  it("keeps the start of a project in progress, and does not end it in the past", () => {
    expect(dates([project(1, { status: "in_progress", startDate: "2026-12-28", durationDays: 3 }), project(2, { dependsOn: [1] })])).toEqual([
      [1, "2026-12-28", "2027-01-04"],
      [2, "2027-01-05", "2027-01-05"],
    ]);
  });

  it("does not wait for finished or cancelled projects", () => {
    expect(dates([project(1, { status: "done", durationDays: 9 }), project(2, { status: "cancelled" }), project(3, { dependsOn: [1, 2] })])).toEqual([[3, TODAY, TODAY]]);
    expect(buildSchedule([project(1, { status: "done" })], TODAY)).toMatchObject({ start: null, end: null, projects: [], months: [] });
  });

  it("marks the projects that set the finish date, and the late ones", () => {
    const { projects, end, days } = buildSchedule([project(1, { durationDays: 10 }), project(2, { durationDays: 2 }), project(3, { dependsOn: [1, 2], durationDays: 2, targetDate: "2027-01-12" })], TODAY);
    expect(projects.map((p) => [p.id, p.critical, p.lateDays])).toEqual([[1, true, 0], [2, false, 0], [3, true, 3]]);
    expect([end, days]).toEqual(["2027-01-15", 12]);
  });

  it("adds up the cost, with the budget for a project with no prices", () => {
    const s = buildSchedule(
      [
        project(1, { budget: 5000, durationDays: 40, totals: { total: 1000.5, spent: 200, unpriced: 2 } }),
        project(2, { budget: 300, dependsOn: [1], durationDays: 40 }),
        project(3, { dependsOn: [2], totals: { total: 50, spent: 0, unpriced: 0 } }),
      ],
      TODAY
    );
    expect(s).toMatchObject({ cost: 1350.5, spent: 200, left: 1150.5, unpriced: 2 });
    expect(s.projects.map((p) => p.costFrom)).toEqual(["items", "budget", "items"]);
    expect(s.months).toEqual([
      { month: "2027-01", cost: 800.5 },
      { month: "2027-02", cost: 300 },
      { month: "2027-03", cost: 50 },
    ]);
  });

  it("does not hang on a loop", () => {
    const loop = [project(1, { dependsOn: [2] }), project(2, { dependsOn: [1] })];
    expect(buildSchedule(loop, TODAY).projects).toHaveLength(2);
    expect([...projectsBefore(1, loop)].sort()).toEqual([1, 2]);
  });

  it("is the same file in the app", () => {
    const root = path.resolve(__dirname, "..", "..", "..");
    expect(fs.readFileSync(path.join(root, "apps/mobile/src/lib/schedule.ts"), "utf8")).toBe(fs.readFileSync(path.join(root, "src/lib/schedule.ts"), "utf8"));
  });
});
