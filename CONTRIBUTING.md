# Contributing to Tuis

## Before Raising a PR

All the checks must pass locally before you push. CI runs them too.

### 1. The server

```bash
bun run typecheck
bun run lint
bun run test
```

### 2. The app

```bash
cd apps/mobile
npm run typecheck
npm run lint
npm test
npm run build:web && npm run test:e2e:web
```

Playwright runs in strict mode. If a locator finds more than one element, the test fails. Use a more specific locator, for example a role in a dialog or a `testID`.

## Writing Tests

### Server unit tests

- Put them in `src/app/api/__tests__/` (routes) or `src/server/__tests__/` (the server).
- Use an in-memory `bun:sqlite` database. Turn on foreign keys, as the server does: `sqlite.exec("PRAGMA foreign_keys = ON")`.
- Mock `@/lib/db` with `vi.mock()` to inject the test DB.
- Create the tables with raw SQL in `createTables()`. Reset them for each test in `beforeEach`.

### App e2e tests

- Put them in `apps/mobile/e2e/`. They run against the demo server in the web app, so they need no Tuis server.
- Start each test with the demo: click **Try the demo**, then choose a person.
- Each test gets a new page, so the demo data starts again for each test.

## Find the cause of an e2e failure

When a test fails, look at the live page first. Do not start with `trace.zip`. The page shows the true state. A trace needs 5 or more steps to read.

### First: print the page and take a screenshot

Add these lines to the test, immediately before the assertion that fails:

```ts
console.log(await page.locator("main").innerText());
await page.screenshot({ path: "debug.png" });
```

Run only that spec again. Usually this shows at once if the data is on the page, and if it is inside the locator.

### Second: use the interactive tools

```bash
npx playwright test e2e/<spec>.spec.ts --debug    # step through with inspector
npx playwright test e2e/<spec>.spec.ts --ui       # time-travel UI
npx playwright test e2e/<spec>.spec.ts --headed   # watch the browser run
```

### Last: read the trace

Read the trace only if the failure occurs in CI and you cannot make it occur locally. Then use the trace viewer:

```bash
npx playwright show-trace test-results/.../trace.zip
```

Do not unzip the trace and search its files by hand.

### Recurring locator gotchas

Check these before you look deeper:

- **The navigation and the screen can show the same word.** The side bar and the phone tab bar have the area names. Scope to `getByRole('navigation')` or `getByRole('tablist')`, or to the main content.
- **A sheet is a dialog.** Scope a locator to `getByRole('dialog', { name: 'New chore' })`. Otherwise a chip such as "Garden" can match in the sheet and on the screen behind it.
- **On a computer, a split view shows a name in the list and in the detail.** Scope to the detail, or use the phone project.
- **Each test gets a new `BrowserContext`.** Do not expect the storage of one test in the next test.

## Code Style

- No new lint warnings.
- In the app, take colours from `useColors()` in `src/lib/theme.ts`. Do not write a colour value in a component. Dark mode then works.
- Prefer a change to a file that exists over a new file.
