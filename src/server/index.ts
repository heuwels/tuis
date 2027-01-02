import path from "path";
import * as Sentry from "@sentry/bun";
import { getDbPath } from "@/lib/db";
import { backupDatabase, checkDatabase } from "@/lib/db/backup";
import { maxUploadBytes } from "@/lib/storage";
import { createApp } from "./app";

// The Tuis server. Run it with Bun:
//   bun src/server/index.ts
// PORT (3000) and TUIS_HOST (0.0.0.0) set the address.

const root = path.resolve(import.meta.dir, "..", "..");

const dsn = process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) Sentry.init({ dsn, tracesSampleRate: 0.1 });

const damage = checkDatabase(getDbPath());
if (damage.length > 0) {
  console.error(`The database is damaged. Tuis made no copy and deleted no copies. See "Repair a damaged database" in the README.\n${damage.join("\n")}`);
  if (dsn) Sentry.captureMessage("The database is damaged", { level: "fatal", extra: { damage } });
} else {
  const backup = backupDatabase(getDbPath());
  if (backup) console.log(`Database copy: ${backup}`);
}

const app = await createApp({
  root,
  onError: (error) => {
    if (dsn) Sentry.captureException(error);
  },
});

const server = Bun.serve({
  port: Number(process.env.PORT || 3000),
  hostname: process.env.TUIS_HOST || "0.0.0.0",
  // A form with a file is a little larger than the file. Allow some room.
  maxRequestBodySize: Math.max(64 * 1024 * 1024, maxUploadBytes() + 4 * 1024 * 1024),
  idleTimeout: 120,
  fetch: app.fetch,
});

console.log(`Tuis is running at http://${server.hostname}:${server.port} with ${app.routes.length} API routes`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop();
    process.exit(0);
  });
}
