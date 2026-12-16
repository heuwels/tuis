# Tuis

*Afrikaans for "at home"*

A household management app for tracking chores, meal planning, shopping lists, appliances, vendors, and quotes. Built with Next.js, SQLite, and Tailwind CSS.

## Screenshots

### Dashboard
Home hub with stats overview, tonight's meal, shopping progress, recent completions, and task sections.

![Dashboard](docs/screenshots/01-dashboard.png)

<details>
<summary>Mobile view</summary>

![Dashboard Mobile](docs/screenshots/01-dashboard-mobile.png)
</details>

### Chores
Track household tasks with area/frequency filters, status grouping (overdue, today, upcoming), completion, and snooze.

![Tasks](docs/screenshots/02-tasks.png)

<details>
<summary>Mobile view</summary>

![Tasks Mobile](docs/screenshots/02-tasks-mobile.png)
</details>

### Shopping Lists
Multiple colour-coded shopping lists with items, quantities, check-off, and autocomplete suggestions.

![Shopping](docs/screenshots/03-shopping.png)

<details>
<summary>Mobile view</summary>

![Shopping Mobile](docs/screenshots/03-shopping-mobile.png)
</details>

### Meal Planner
Weekly meal planning with recipe picker, custom meals, servings multiplier, and ingredient aggregation for shopping.

![Meals](docs/screenshots/04-meals.png)

<details>
<summary>Mobile view</summary>

![Meals Mobile](docs/screenshots/04-meals-mobile.png)
</details>

### Recipe Library
Create and manage recipes with structured ingredients (amount, unit, section), prep/cook times, and scaling.

| Recipes | Recipe Detail |
|---------|---------------|
| ![Recipes](docs/screenshots/05-recipes.png) | ![Recipe Detail](docs/screenshots/05-recipe-detail.png) |

### Appliances
Track appliances with brand, model, warranty dates, linked chores, and service history.

| Appliances | Appliance Detail |
|------------|------------------|
| ![Appliances](docs/screenshots/06-appliances.png) | ![Appliance Detail](docs/screenshots/06-appliance-detail.png) |

### Vendors
Manage service providers with categories, ratings, contact details, and job history.

| Vendors | Vendor Detail |
|---------|---------------|
| ![Vendors](docs/screenshots/07-vendors.png) | ![Vendor Detail](docs/screenshots/07-vendor-detail.png) |

### Quotes
Track vendor quotes with labour/materials breakdown, status management, and Home Maintenance budget from Actual Budget.

| Quotes | Quote Detail |
|--------|--------------|
| ![Quotes](docs/screenshots/08-quotes.png) | ![Quote Detail](docs/screenshots/08-quote-detail.png) |

<details>
<summary>Mobile view</summary>

![Quotes Mobile](docs/screenshots/08-quotes-mobile.png)
</details>

### Together
Shared activity wishlist for things to do as a couple - locations, restaurants, films, dishes, and activities.

![Together](docs/screenshots/09-together.png)

### Stats
Task completion analytics with trends, area breakdown, and most completed tasks.

![Stats](docs/screenshots/10-stats.png)

### Settings
Household member management with colour picker.

![Settings](docs/screenshots/11-settings.png)

## Getting Started

```bash
npm install
npm run seed:demo  # Populate with demo data (optional)
npm run dev        # Start dev server at http://localhost:3000
```

## The Tuis app

The Tuis app runs on iOS, Android and the web. It is in `apps/mobile`. It connects to your server and has Home, Chores, Shopping, Meals and Recipes. See `apps/mobile/README.md`.

The Docker image serves the web app at `/app`. It uses the browser session of the server, so it needs no pairing.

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

### Browser apps on a different address

A browser app on a different address must have permission to call the API. Put its address in `TUIS_ALLOWED_ORIGINS`. Use commas between addresses:

```bash
TUIS_ALLOWED_ORIGINS=http://localhost:5182
```

These apps must use a token. A session cookie does not work from a different address.

## Scripts

| Script | Description |
|--------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Production build |
| `npm run seed` | Seed tasks from CSV |
| `npm run seed:demo` | Seed all features with demo data |
| `npm test` | Run unit tests (Vitest) |
| `npm run test:e2e` | Run end-to-end tests (Playwright) |
| `npm run test:coverage` | Run tests with coverage report |

## Tech Stack

- **Framework**: Next.js 16 with React 19
- **Database**: SQLite with Drizzle ORM
- **UI**: Tailwind CSS + Radix UI (shadcn/ui)
- **Testing**: Vitest (unit) + Playwright (e2e)
- **Budget Integration**: Actual Budget API
