# Tuis: Household Management App

**IMPORTANT: Before you make changes, read `CONTRIBUTING.md` for the test requirements. The unit tests, the type check, the lint and the e2e tests must pass locally.**

## Overview
Tuis (Afrikaans for "at home") is a self-hosted household app. It has chores, meal planning, shopping lists, recipes, appliances, contacts, vendors, quotes, vehicles, finance, couple activities, stats, projects, a site plan and an inventory.

It has two parts:

- **The server** (this folder): a Bun HTTP server with the API and one SQLite file. It also serves the web app.
- **The app** (`apps/mobile`): one Expo app for iOS, Android and the web. It is a client of the API and keeps no data of its own.

**The data must never be lost.** The database file and the uploads are the household's records. See "Data safety" below before you change anything in `src/lib/db` or a write route.

## Tech Stack
- **Server**: Bun (`src/server`), with file-based API routes in `src/app/api`
- **Language**: TypeScript
- **Database**: SQLite through `bun:sqlite` and Drizzle ORM
- **App**: Expo, React Native, Expo Router, TanStack Query (see `apps/mobile/README.md`)

## Project Structure
```
src/
  app/api/          # API route handlers: <path>/route.ts exports GET, POST, PUT, PATCH, DELETE
    __tests__/      # Unit tests of the routes
  server/           # The Bun server: index.ts (start), app.ts (gate + routing), router.ts, web.ts (the web app)
  lib/
    http.ts         # NextRequest / NextResponse: the small part of next/server that the handlers use
    db/             # Connection (index.ts), schema (schema.ts), backup.ts, seeds
    auth/           # Access control: gate.ts, scopes.ts, session.ts, pairing.ts, validate.ts
    calendar/       # Google Calendar sync and the Google sign-in (oauth.ts)
    mcp/            # The MCP tools at /api/mcp
    files.ts        # Files that belong to a record (the documents of an appliance), and the links that open them
    contacts.ts     # The address book. vcard.ts makes the contact files for iOS and Android
    projectPdf.ts   # The PDF of a project, with pdfkit. Diagrams go in as PNG from site/png.ts
    storage.ts      # The uploads folder
    tmdb.ts         # Film and show data for Activities. media.ts has the shape, media-refresh.ts gets new copies
    site/           # The site plan: geometry, the SVG drawing, the PNG, the store
apps/mobile/        # The Expo app
mcp-server/         # The MCP server for stdio
cli/                # The command-line client
```

**Activities** was "Together" until 2026-12-30. The people see "Activities". The code, the API path `/api/together` and the app path `/together` keep the old name, because installed apps and links use them.

## Key Patterns

### API Routes
- A route is `src/app/api/<path>/route.ts`. `[id]` is a parameter and `[...path]` is a catch-all, as in the Next.js App Router. `src/server/router.ts` finds the routes at start.
- Import `NextRequest` and `NextResponse` from `@/lib/http`. Do not import `next/server`: Next.js is not installed.
- Handlers get `(request, { params })`, where `params` is a Promise.
- Import `db` from `@/lib/db` and the tables from `@/lib/db/schema`.

### Database
- The file is `chore-calendar.db` in the data folder: `TUIS_DATA_DIR`, else `/app/data` in Docker, else the current folder. Uploads are in `<data folder>/uploads`.
- `src/lib/db/index.ts` creates the tables and runs the migrations at the first query. The connection has `foreign_keys = ON`, `busy_timeout = 5000` and `synchronous = FULL` (`configureConnection`). better-sqlite3 had the first two by default. Do not remove them.
- Drizzle types `.run()` as `void` on Bun, but it returns `{ changes, lastInsertRowid }`. The `Db` type in `index.ts` says so.

### Data safety
- Never change or drop a column or a table in a way that loses data. Add columns with `ALTER TABLE ... ADD COLUMN` in a `try` block, as the other migrations do.
- A migration that moves data must run in a transaction and must be safe to run again.
- The server copies the database into `<data folder>/backups` at each start, before the migrations (`src/lib/db/backup.ts`). Keep this before `initDb`. It checks the database first. If the database is damaged, it makes no copy and deletes none, and `/api/info` sends `databaseDamaged: true`.
- A push of a project plan must keep the work of the household (`src/lib/projects.ts`). Keep the ticks, the fields in `edited`, and the items with `origin = 'user'`. Delete an item that leaves the plan only if the household did not use it.
- Each change to a site plan keeps a copy of the site first (`site_history` in `src/lib/site/store.ts`). Keep this for each new write to a site.
- Appliances have documents in the `files` table. The old `manualUrl` and `warrantyDocUrl` links stay. The app shows a link that exists. It has no field for a new link.
- `/api/files/<code>` is public. The code is random, is for one file and works for 5 minutes (`makeLink` in `src/lib/files.ts`). The export of the contacts and the PDF of a project use it too (`makeDataLink`). Those files are only in memory.
- The PUT route of Activities (`/api/together`) changes `media` (the film data from TMDB) only when the body has it. An older client does not send it, so the data stays.
- The PUT routes of appliances (both route trees) and vehicles change `siteId` and `featureKey` only when the body has them. An older client does not send them, so the place stays.
- A PUT route that replaces a whole record must get every field from the client. The app sends the whole record for recipes, vehicles and activities for this reason.
- To check a change to the server, compare it with the previous version. Run the same API calls against both, each on a copy of one database. Then compare the responses and the rows.

### Access Control
- `src/server/app.ts` runs `gate()` from `src/lib/auth/gate.ts` for each call to `/api`. The web app itself is public: it holds no data.
- `routeAccess()` in `src/lib/auth/scopes.ts` sets the access for each API route. A new API route is `browser-only` until you add it there.
- With no `TUIS_PASSWORD`, requests with no token get full access. With `TUIS_PASSWORD`, they need a session cookie from `POST /api/session`.
- Requests with a token are checked for scope on every route, including `/api/households/*`.
- `/api/households/:id/reminders` and `/api/households/:id/calendar.ics` accept any token and leave out the areas that the token cannot read (`requestScopes()` in `validate.ts`). Only the calendar feed reads a token from `?token=` (`src/server/app.ts`).
- Devices pair through `/api/pair`. See "Access control" in the README.

### The app (`apps/mobile`)
- It has its own `package.json`, lint config and tests. The root type check, lint and tests ignore `apps/`. Run the app checks in `apps/mobile`: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build:web && npm run test:e2e:web`.
- `src/api/` in the app records the API contracts as types. When you change an API route that the app uses, change the type and the demo server (`src/demo/`).
- `src/lib/nextDue.ts` and `src/lib/ingredients.ts` in the app are copies of server files. `src/lib/upcoming.ts` in the app is a copy of the rules in `src/lib/reminders.ts` on the server. `itemCost` and `totalsOf` in `src/lib/projects.ts` of the app are copies of the same functions on the server. Change both copies together.
- `src/lib/fuel.ts`, `src/lib/schedule.ts`, `src/lib/vcard.ts` and `src/lib/projectText.ts` in the app are exact copies of the server files. A server test fails when they differ. `schedule.ts` makes the timeline of the projects.
- `modules/tuis-native`, `plugins/` and `src/widgets/` in the app are native code or go into a native target. The VM cannot compile them. The "Native build" workflow does.
- `src/lib/site/geometry.ts` and `src/lib/site/render.ts` in the app are exact copies of the server files. The demo uses them to draw the site. A server test fails when they differ. Copy the files after each change.
- `bun run build:web` exports the app into `web/`. The server serves `web/` and gives `index.html` for each path that is not a file.
- Install the app packages on the Mac, not in the VM.

### User Identity
- A user is a household member that the app chooses on the device. A user is not a login. The app keeps the choice in its storage.

## Testing

**All new features must include unit tests. Features of the app need e2e tests too.**

- **Server unit tests** (Vitest on Bun): `src/app/api/__tests__/*.test.ts` and `src/server/__tests__/`
  - Use an in-memory `bun:sqlite` database and turn on foreign keys (`PRAGMA foreign_keys = ON`).
  - Mock `@/lib/db` with `vi.mock()` to inject the test DB.
  - Import and call the route handlers directly.
  - `src/server/__tests__/server.test.ts` runs the real server on a temporary data folder.
- **App tests**: see `apps/mobile/README.md`. The e2e tests use the demo server, so they need no Tuis server.

## Commands
```bash
bun run dev          # Start the server with restart on change
bun run start        # Start the server
bun run build:web    # Export the web app into web/
bun run seed         # Add the chores from the CSV file
bun run seed:demo    # Add sample data
bun run db:studio    # Drizzle Kit studio
bun run test         # Server tests
bun run typecheck    # Type check
bun run lint         # ESLint
```

## Deployment
- The Dockerfile builds the web app, then runs `bun src/server/index.ts` as user 1001. The data volume is `/app/data`.
- `.github/workflows/docker.yml` pushes the image to `ghcr.io/heuwels/tuis` for each push to master, with the tag `latest`.
- Runs on the home server at tuis.home.lukeboyle.com.
