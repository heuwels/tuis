# Tuis

*Afrikaans for "at home"*

Tuis is a self-hosted app for a household. It keeps the chores, the meals, the shopping, the recipes and the rest of the house in one place.

Tuis has two parts:

- **The server** keeps the data in one SQLite file and has the API. It runs on [Bun](https://bun.sh).
- **The app** runs on iOS, Android and the web. It is one Expo app in `apps/mobile`. The server also serves the web version of the app.

## Screenshots

The screenshots show the demo of the app. On a computer, the app has a side bar and two columns. On a phone, it has tabs at the bottom. The other areas open from **More**.

<p>
<img src="docs/screenshots/01-dashboard-mobile.png" alt="Home on a phone" width="260">
<img src="docs/screenshots/02-tasks-mobile.png" alt="Chores on a phone" width="260">
<img src="docs/screenshots/14-more-mobile.png" alt="All the areas on a phone" width="260">
</p>

### Home
The chores to do now, tonight's meal, the shopping, the bills that are near and the chores done this week.

![Home](docs/screenshots/01-dashboard.png)

<details>
<summary>Dark mode</summary>

![Home in dark mode](docs/screenshots/01-dashboard-dark.png)
</details>

### Chores
Chores in groups: late, today, this week, later and when needed. Swipe a chore to mark it done or to snooze it. You can undo it from the message at the bottom. A chore can belong to an appliance.

![Chores](docs/screenshots/02-tasks.png)

### Shopping
Shopping lists with colours, quantities and suggestions. On a phone, the lists work with no connection. Tuis sends the changes when it can reach the server again.

![Shopping](docs/screenshots/03-shopping.png)

<p>
<img src="docs/screenshots/03-shopping-mobile.png" alt="Shopping on a phone" width="260">
<img src="docs/screenshots/03-shopping-offline-mobile.png" alt="Shopping with no connection" width="260">
</p>

### Meals and recipes
A meal plan for the week. One button puts the ingredients on a shopping list. Recipes have ingredients in sections, scaling, prep reminders and a cook mode.

![Meals](docs/screenshots/04-meals.png)
![A recipe](docs/screenshots/05-recipes.png)

<p>
<img src="docs/screenshots/04-meals-mobile.png" alt="Meals on a phone" width="260">
<img src="docs/screenshots/05-cook-mobile.png" alt="Cook mode" width="260">
</p>

### Activities
A shared list of things to do as a couple: places, restaurants, films, dishes and outings.

![Activities](docs/screenshots/09-together.png)

<details>
<summary>Phone</summary>

![Activities on a phone](docs/screenshots/09-together-mobile.png)
</details>

### Vehicles
Rego, insurance and warranty dates, a fuel log, services and the full running cost. The charts show the fuel economy, the price of fuel, the spending and the distance.

![Vehicles](docs/screenshots/12-vehicles.png)

**Quick refuel** records a fill-up at the pump. On a phone, take a photo of the odometer and a photo of the pump, and Tuis reads the numbers. With no reception, the fill-up waits on the phone. A widget opens this screen from the home screen of the phone.

<p>
<img src="docs/screenshots/12-refuel-mobile.png" alt="Quick refuel" width="260">
<img src="docs/screenshots/12-vehicles-mobile.png" alt="A vehicle on a phone" width="260">
</p>

<details>
<summary>The full vehicle page</summary>

![The full vehicle page, with the fuel charts](docs/screenshots/12-vehicles-full.png)
</details>

### Projects
Jobs around the house, planned with Claude. Each project has a price list, the equipment, the method in steps, diagrams, charts and the open questions. Tick off what you buy and what you do. Make chores from the steps. See "Plan a project with Claude" below.

![A project](docs/screenshots/15-projects.png)

**Export to PDF** makes a document to print, with the materials, the equipment, the method and the diagrams. Each item and each step has a box to tick with a pen. It also has the summary, the cost, the questions, your notes and the site plan. Items that are not in the plan are left out.

A project can wait for other projects. The timeline shows the dates, the order, the finish date and the cost in each month. See "Put the projects in order" below.

![The timeline and the cost of the projects](docs/screenshots/15-timeline.png)

<details>
<summary>Materials, method and site plan of a project</summary>

![Materials](docs/screenshots/15-project-materials.png)
![Method with diagrams](docs/screenshots/15-project-method.png)
![The changes to the site plan](docs/screenshots/15-project-site.png)
</details>

<details>
<summary>Phone</summary>

![The timeline on a phone](docs/screenshots/15-timeline-mobile.png)
</details>

### Site plan
A drawing of the block and the house with real sizes, which Claude draws from a photo. See "Draw the site plan with Claude" below.

![Site plan](docs/screenshots/16-site.png)

### Inventory
Your tools and gear, and the room or the building that each thing is in.

![Inventory](docs/screenshots/17-inventory.png)

### Contacts
The address book of the household: family, friends, neighbours, the school and the doctor. Each contact can have phone numbers, email addresses, an address, a birthday and notes. **Export to iOS** and **Export to Android** make a contact file that the phone can add to its own contacts. You can export everyone, one group or one contact.

![Contacts](docs/screenshots/18-contacts.png)

### Appliances, vendors and quotes
Warranties, documents, linked chores and the service history of each appliance. Add the manual, the warranty and the receipt as a PDF or a photo. Vendors with call, email and website actions. Quotes with a cost breakdown and the Home Maintenance budget from Actual Budget.

![Appliances](docs/screenshots/06-appliances.png)
![Vendors](docs/screenshots/07-vendors.png)
![Quotes](docs/screenshots/08-quotes.png)

<details>
<summary>Phone</summary>

![Quotes on a phone](docs/screenshots/08-quotes-mobile.png)
</details>

### Finance
Finance has three parts.

![Finance](docs/screenshots/13-finance.png)

**Recurring costs** has the insurance, bills, subscriptions and memberships. It shows the cost per month and per year, and it reminds you before the due date. A cost for a vehicle sets the rego date or the insurance date of that vehicle.

![Recurring costs](docs/screenshots/13-recurring.png)

Tuis keeps each price, so you can see how much a renewal went up.

![The price history of an insurance](docs/screenshots/13-recurring-cost.png)

**Property** has the equity, loan payments, rates, valuations and income.

<details>
<summary>The property page, with the equity charts</summary>

![Property](docs/screenshots/13-property.png)
</details>

**Expenses** has the costs that come once, by category and month.

![Expenses](docs/screenshots/13-expenses.png)

### Stats
The charts of the house on one screen. Each section opens the screen with its records.

- **Property**: equity, home value, loan to value, payments, income and repayments.
- **Recurring costs**: the cost per month and per year, for each type.
- **Fuel, for each vehicle**: economy, spending, price and distance.
- **Household expenses**: the last 12 months, by category.

![Stats](docs/screenshots/10-stats.png)

<details>
<summary>The full stats page</summary>

![The full stats page](docs/screenshots/10-stats-full.png)
</details>

<details>
<summary>Phone</summary>

![Stats on a phone](docs/screenshots/10-stats-mobile.png)
</details>

### Settings
People, households, device pairing, access tokens, Google Calendar, the calendar feed, reminders and the theme.

![Settings](docs/screenshots/11-settings.png)

## Getting Started

Install [Bun](https://bun.sh) 1.3 or later. The app needs Node.js 22.13 or later.

```bash
bun install
bun run seed:demo   # Optional: add sample data
bun run build:web   # Export the web app into web/
bun run dev         # Start the server at http://localhost:3000
```

The server serves the web app from `web/`. Run `bun run build:web` again after you change the app.

To work on the app with live reload, run the server and the app together:

```bash
TUIS_ALLOWED_ORIGINS=http://localhost:5182 PORT=3001 bun run dev
cd apps/mobile && npm install && npm run dev   # http://localhost:5182
```

Then type `localhost:3001` on the connect screen. See `apps/mobile/README.md` for the iOS and Android builds.

## Your data

All the data is in the data folder: the database `chore-calendar.db` and the `uploads` folder. In Docker, the data folder is `/app/data`. Keep it in a volume. Outside Docker, it is the current folder. `TUIS_DATA_DIR` sets a different folder.

### Time zone

The server decides which day is "today" for the due dates, the reminders and the stats. The Docker image uses `Australia/Sydney`. Set `TZ` on the container to your time zone, for example `TZ=Europe/London`.

### Uploads

The photos and the documents are in the `uploads` folder in the data folder. A copy of the database alone does not include them, so make a backup of the full data folder.

A file can have 50 MB. `MAX_UPLOAD_SIZE_MB` sets a different limit. Tuis accepts PDF, JPEG, PNG, WebP and GIF files.

### Database copies

Each time the server starts, it copies the database into `backups/` in the data folder before it changes anything. It keeps the 10 newest copies. `TUIS_BACKUPS` sets the number of copies. Set it to `0` for no copies.

To restore a copy, stop the server. Then replace `chore-calendar.db` with the copy and delete `chore-calendar.db-wal` and `chore-calendar.db-shm`.

### Repair a damaged database

Each time the server starts, it checks the database for damage. If it finds damage, it makes no copy and deletes no copies. The home screen shows a warning, and the server log shows the problems.

1. Stop the server.
2. Make a copy of the full data folder.
3. Find the newest copy in `backups/` that has no damage. For each copy, run `sqlite3 <copy> "PRAGMA integrity_check"`. A good copy gives `ok`.
4. Restore that copy, as the section above tells you. You lose the changes that are newer than the copy.
5. Start the server.

To keep the newer changes, try `sqlite3 chore-calendar.db ".recover" | sqlite3 repaired.db` on the copy from step 2. Then compare the result with the good copy before you use it.

### Upgrade from the Next.js version

The Bun server uses the same database file, the same tables and the same data folder as the Next.js version. You do not have to move or convert data.

1. Make a copy of the data volume.
2. Pull the new image and start it with the same volume.
3. Open the server in a browser. The old pages now open the app. The old service worker removes itself.

The server makes a backup at the first start too. To go back to the Next.js version, start the previous image with the same volume. Both versions use the same tables.

These settings changed:

- `NEXTAUTH_SECRET` is not necessary now. The server keeps `NEXTAUTH_URL` (or `AUTH_URL`) for the Google sign-in.
- The Google sign-in address in the Google Cloud console stays `<server address>/api/auth/callback/google`.
- `NEXT_PUBLIC_SENTRY_DSN` still works. `SENTRY_DSN` works too.

## Access control

By default, Tuis has no password, and all people on your network have full access. Use this setting only on a private network, or behind a VPN such as Tailscale.

Before you make the server available on the internet, set a password:

```bash
TUIS_PASSWORD=choose-a-long-password
```

When `TUIS_PASSWORD` has a value:

- A browser must sign in at `/login`. The session lasts 30 days. If you change the password, all browsers must sign in again.
- An app or a script must send a token in the `Authorization: Bearer` header.
- `GET /api/info`, `POST /api/session` and `POST /api/pair` stay public.

### Pair a device

1. Open **Settings** in a browser.
2. In **Pair a device**, click **Show pairing code**.
3. In the Tuis app, scan the QR code.

If the device has no camera, type the server address and the code in the app. Each code works one time, for 10 minutes. The app gets a device token with full access. Each device shows in **Personal Access Tokens**. To disconnect a device, delete its token.

The app can also pair with the server password. When the server has no password, the app pairs with no code.

### Tokens and scopes

- A token works only on the routes that its scopes allow. This includes the `/api/households/...` routes and the MCP tools.
- A token cannot make tokens, make pairing codes or change the Google Calendar connection. Use a browser for these.
- The reminders and the calendar feed accept any valid token. They leave out each area that the token cannot read.

## Film and show data

Tuis can get posters and details for the films and shows on the Activities list. The data comes from [TMDB](https://www.themoviedb.org), the main source of film data in Jellyfin. This is optional.

1. Make a free account at TMDB.
2. In the account settings, open **API** and ask for a key. A key is free for personal use.
3. Copy the **API Read Access Token**. The shorter **API Key** works too.
4. Set the value on the server, then start the server again:

```bash
TMDB_API_KEY=your-token
```

Then add an idea in Activities, type the title and choose **Film or show**. Tap the correct match. To add the details to an idea that exists, tap **Edit**.

- The server sends the title that you type to TMDB. With no key, it sends nothing.
- The app loads the pictures from the image server of TMDB.
- The server keeps the details in the database. When you open the list, it gets a new copy of details that are older than 30 days. TMDB does not allow a copy that is older than 6 months.

This application uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.

## Reminders and the calendar feed

**Reminders.** The iOS and Android apps can remind you of three things:

- The prep steps of the recipes on the meal plan. Add the steps when you edit a recipe. An example is "Take the beef out of the freezer, the day before at 18:00".
- The chores of the day, each morning.
- The rego, insurance and warranty dates.

Turn them on in **Settings > Reminders** on each phone. The phone schedules the reminders itself. No data goes through a push service. The app updates the reminders when it opens, after each change, and now and then in the background. A change on another phone arrives at the next update.

**Calendar feed.** `GET /api/households/<id>/calendar.ics` gives the meals, the prep steps, the chores and the house dates for the next 60 days. Subscribe to it in a calendar app. **Settings > Calendar feed** shows the link.

If the server has a password, a calendar app cannot sign in. Then the link holds a read-only token in `?token=`. Only this route reads a token from the address. To stop a feed, delete its token.

## Plan a project with Claude

Connect Claude to the MCP server of Tuis at `/api/mcp`. Then use the `plan-project` prompt, for example "Move the garden shed and lay a patio". In Claude Code, the prompt is the `/mcp__tuis__plan-project` command.

Claude reads what Tuis knows, then asks about the details, one question at a time. Then Claude pushes the plan with the `push_project` tool. The plan has these parts:

- Materials, with the quantity, the price, the supplier and the date of the price.
- Equipment that you own, buy, hire or borrow.
- The method in steps, grouped in phases.
- Diagrams as SVG, and bar, ring and timeline charts.
- The questions that are still open, for example a permit to check with the council.

Claude can push a new version of the plan at any time. A new version keeps your work:

- Each tick stays.
- A field that you change in the app stays, for example a price. The result of the push tells Claude which fields it kept.
- An item that you add in the app stays.
- An item that leaves the plan is deleted, unless you ticked it or changed it. Then it shows under "Not in the plan".
- Each push is kept as a version.

The server refuses an SVG with a script, an event attribute, an embedded element or a link out. A paired device gets the `projects` scopes when the server starts.

A plan can also change the site plan, for example a new patio or the shed in a new place. The app draws these changes over the site in green. The site itself does not change until you tap "The work is done: update the site plan". The "Make chores" button on the Method tab makes a chore from each open step.

### Put the projects in order

A project can depend on other projects. For example, you must move the shed before you replace the boards behind it. Open the project, tap **Edit** and choose the projects under "Do these projects first". Claude can also set them, with `dependsOn` in `push_project`.

Tap **Timeline and cost** in Projects to see all the open projects on one chart:

- A project starts on the day after the last project that it waits for. It does not start before today, or before the start date that you set.
- The length is the number of days that you type. With no number, Tuis adds up the times of the steps, at 8 hours for each day. With no times, it uses one day.
- A dark bar sets the last finish date. A delay to that project delays the last finish date.
- An orange bar shows a project that ends after its "Finish by" date.
- The cost comes from the materials and the equipment. If no item has a price, Tuis uses the budget.
- The money still to spend shows in the month that each project starts.

Finished and cancelled projects are not on the chart, and no project waits for them. Tuis refuses a loop, for example two projects that wait for each other. Claude reads the same timeline with the `get_project_timeline` tool.

## Draw the site plan with Claude

The site plan is a drawing of your block and your house. All sizes are in millimetres, from a corner of the block. Claude reads the plan to measure, to find things and to plan projects.

1. In the app, open Site plan and tap "Start a site plan".
2. Tap "Add a photo" and choose a photo of the block from above. A satellite screenshot or the plan from the sale is best. A photo from the yard is not good enough.
3. In Claude, use the `draw-site` prompt of the Tuis MCP server.
4. Claude traces the boundary, the buildings, the surfaces, the fences, the trees and the fixtures. After each change, Claude looks at the drawing with the photo under it (`site_render`).
5. Claude asks you for one long length that you measured, for example the back fence. Then Claude scales the drawing to it (`site_calibrate`).

Each feature shows how sure its sizes are: measured, traced from a photo, or guessed. When you measure a feature, mark it Measured in the app. Claude uses `site_measure` for each size in a plan, and says when a cost depends on a size that is not measured.

The server keeps a copy of the site before each change. To undo a change, open History on the Site plan screen and tap "Put back".

You can make small changes in the app. Tap a tree, a room or a fence on the drawing. Then change its name, delete it, or drag it to a new place. Tap "Save" to keep the new name and the new place.

A building takes its rooms with it. A door or a gate slides along its wall or fence. The boundary does not move.

The inventory is a list of the things in the house and where they are. Claude uses it to answer "Where is the drill?" and to mark project equipment that you own. A paired device gets the `sites` and `inventory` scopes when the server starts.

### Browser apps on a different address

A browser app on a different address must have permission to call the API. Put its address in `TUIS_ALLOWED_ORIGINS`. Use commas between addresses:

```bash
TUIS_ALLOWED_ORIGINS=http://localhost:5182
```

These apps must use a token. A session cookie does not work from a different address.

## Scripts

| Script | Description |
|--------|-------------|
| `bun run dev` | Start the server and restart it when a file changes |
| `bun run start` | Start the server |
| `bun run build:web` | Export the web app into `web/` |
| `bun run seed` | Add the chores from the CSV file |
| `bun run seed:demo` | Add sample data for all areas |
| `bun run test` | Run the server tests (Vitest on Bun) |
| `bun run typecheck` | Check the types |
| `bun run lint` | Run ESLint |

## Tech Stack

- **Server**: Bun, with the route handlers in `src/app/api` (file-based routing, as in Next.js)
- **Database**: SQLite (`bun:sqlite`) with Drizzle ORM
- **App**: Expo and React Native for iOS, Android and the web, with Expo Router and TanStack Query
- **Testing**: Vitest (server and app) and Playwright (the web app)
- **Budget Integration**: Actual Budget API

## License

Copyright © 2026 Luke Boyle.

Tuis has the **GNU Affero General Public License v3.0** (AGPLv3). See [LICENSE](LICENSE). You can use, host, study, change and share Tuis. If you run a changed version as a network service, you must offer its source to its users. See section 13 of the license.
