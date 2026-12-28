import { Database } from "bun:sqlite";
import { is } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { getTableConfig, SQLiteTable } from "drizzle-orm/sqlite-core";
import { describe, expect, it } from "vitest";
import { clearFalseTimestamps } from "@/lib/db";
import * as schema from "@/lib/db/schema";

describe("timestamps", () => {
  it("gives no column the text CURRENT_TIMESTAMP as its default", () => {
    const wrong = Object.values(schema)
      .filter((t) => is(t, SQLiteTable))
      .map((t) => getTableConfig(t as SQLiteTable))
      .flatMap((t) => t.columns.filter((c) => c.default === "CURRENT_TIMESTAMP").map((c) => `${t.name}.${c.name}`));
    expect(wrong).toEqual([]);
  });

  it("saves the time of an insert", () => {
    const sqlite = new Database(":memory:");
    sqlite.exec("CREATE TABLE households (id INTEGER PRIMARY KEY, name TEXT NOT NULL, created_at TEXT)");
    const row = drizzle(sqlite).insert(schema.households).values({ name: "Home" }).returning().get();
    expect(row.createdAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  });

  it("clears the false times of older versions and keeps all other values", () => {
    const sqlite = new Database(":memory:");
    sqlite.exec(`
      CREATE TABLE a (id INTEGER PRIMARY KEY, name TEXT, created_at TEXT, updated_at TEXT);
      INSERT INTO a VALUES (1, 'CURRENT_TIMESTAMP', 'CURRENT_TIMESTAMP', '2026-12-20T21:57:46.044Z');
      CREATE TABLE b (id INTEGER PRIMARY KEY, last_used TEXT);
      INSERT INTO b VALUES (1, 'CURRENT_TIMESTAMP'), (2, '2026-12-01 10:00:00');
    `);
    clearFalseTimestamps(sqlite);
    clearFalseTimestamps(sqlite);
    expect(sqlite.prepare("SELECT * FROM a").all()).toEqual([{ id: 1, name: "CURRENT_TIMESTAMP", created_at: null, updated_at: "2026-12-20T21:57:46.044Z" }]);
    expect(sqlite.prepare("SELECT * FROM b ORDER BY id").all()).toEqual([{ id: 1, last_used: null }, { id: 2, last_used: "2026-12-01 10:00:00" }]);
  });
});
