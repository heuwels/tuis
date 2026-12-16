import fs from "fs";
import path from "path";

/**
 * The folder for the database and the uploads. TUIS_DATA_DIR sets it. If it
 * is not set, it is /app/data when that folder exists (Docker), else the
 * current folder.
 */
export function dataDir(): string {
  if (process.env.TUIS_DATA_DIR) return path.resolve(process.env.TUIS_DATA_DIR);
  return fs.existsSync("/app/data") ? "/app/data" : process.cwd();
}
