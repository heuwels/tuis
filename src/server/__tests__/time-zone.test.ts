import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..", "..");

/** Runs code in a new process, because TZ must be set before the process starts. */
function run(tz: string, code: string): string {
  const out = Bun.spawnSync(["bun", "-e", code], { cwd: root, env: { ...process.env, TZ: tz } });
  return out.stdout.toString().trim();
}

// 21:30 UTC on 1 December is 08:30 on 2 December in Sydney.
const code = `
  import { format } from "date-fns";
  import { calculateNextDue } from "./src/lib/tasks/next-due";
  const now = new Date("2026-12-01T21:30:00Z");
  console.log(format(now, "yyyy-MM-dd"), calculateNextDue("Daily", now));
`;

describe("the time zone of the server (#93)", () => {
  it("makes a daily chore due tomorrow after a completion in the morning", () => {
    expect(run("Australia/Sydney", code)).toBe("2026-12-02 2026-12-03");
    // Without a time zone, the chore is due again on the same day in Sydney.
    expect(run("UTC", code)).toBe("2026-12-01 2026-12-02");
  });

  it("is set in the Docker image", () => {
    expect(fs.readFileSync(path.join(root, "Dockerfile"), "utf8")).toMatch(/^ENV TZ=Australia\/Sydney$/m);
  });
});
