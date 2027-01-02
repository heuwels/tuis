import { Database } from "bun:sqlite";
import fs from "fs";
import path from "path";

// A copy of the database at each start of the server, before the migrations
// in index.ts run. The copies are in <data folder>/backups. The server keeps
// the newest TUIS_BACKUPS copies (10 if it is not set, none if it is 0).
// If the database is damaged, the server makes no copy and deletes none. Each
// start would else replace a good copy with a damaged one.

const PREFIX = "chore-calendar-";

export function backupsToKeep(): number {
  const value = Number(process.env.TUIS_BACKUPS ?? 10);
  return Number.isFinite(value) && value >= 0 ? Math.floor(value) : 10;
}

let damage: string[] = [];

/** The damage that the check at the start found. Empty if the database is sound. */
export function databaseDamage(): string[] {
  return damage;
}

/** Run the integrity check of SQLite. Returns the problems, or an empty list. */
export function checkDatabase(dbPath: string): string[] {
  damage = [];
  if (!fs.existsSync(dbPath)) return damage;
  let sqlite: Database | null = null;
  try {
    sqlite = new Database(dbPath);
    sqlite.exec("PRAGMA busy_timeout = 5000");
    const rows = sqlite.query("PRAGMA integrity_check(20)").all() as { integrity_check: string }[];
    damage = rows.map((row) => row.integrity_check).filter((text) => text !== "ok");
  } catch (error) {
    // A lock or a missing permission is not damage. Let the start fail, as before.
    const code = (error as { code?: string }).code ?? "";
    if (!code.startsWith("SQLITE_CORRUPT") && code !== "SQLITE_NOTADB") throw error;
    damage = [(error as Error).message];
  } finally {
    sqlite?.close();
  }
  return damage;
}

/** Copy the database into the backups folder. Returns the path of the copy, or null. */
export function backupDatabase(dbPath: string, keep = backupsToKeep(), now = new Date()): string | null {
  if (keep === 0 || !fs.existsSync(dbPath)) return null;

  const dir = path.join(path.dirname(dbPath), "backups");
  fs.mkdirSync(dir, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const file = path.join(dir, `${PREFIX}${stamp}.db`);

  // VACUUM INTO makes a consistent copy that includes the WAL file.
  const sqlite = new Database(dbPath);
  try {
    sqlite.exec("PRAGMA busy_timeout = 5000");
    sqlite.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  } finally {
    sqlite.close();
  }

  const copies = fs
    .readdirSync(dir)
    .filter((name) => name.startsWith(PREFIX) && name.endsWith(".db"))
    .sort();
  for (const old of copies.slice(0, Math.max(0, copies.length - keep))) {
    fs.rmSync(path.join(dir, old), { force: true });
  }
  return file;
}
