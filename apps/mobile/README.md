# Tuis app

The Tuis app for iOS, Android and the web. It is one Expo app. The app is a client for your own Tuis server. It keeps no data of its own.

The areas are in four groups. **Every day** has Home, Chores, Shopping, Meals, Recipes and Activities. **The house** has Site plan, Appliances, Inventory and Vehicles. **Jobs** has Projects, Quotes and Vendors. **Records** has Contacts, Finance and Stats. `src/lib/areas.ts` has the list. The navigation comes from it.

## Run the app

Use Node 22.13 or later. Install the packages on the computer that runs Metro.

```bash
cd apps/mobile
npm install
npm run dev        # the web app on http://localhost:5182
npm run ios        # a development build on the iOS simulator
npm run android    # a development build on the Android emulator
```

To connect the web app on port 5182 to a local server, start the server with this setting:

```bash
TUIS_ALLOWED_ORIGINS=http://localhost:5182 PORT=3001 bun run dev
```

Then type `localhost:3001` on the connect screen.

## Connect to a server

The app shows the connect screen until it has a server.

1. On the server, open **Settings** in a browser. Find **Pair a device**.
2. In the app, tap **Scan the pairing code**. Point the camera at the QR code.

If the device has no camera, type the server address. If the server has a password, type the pairing code or the server password. The app keeps the device token in the keychain on iOS and Android.

The server also serves the web app at its own address. There, the web app uses the browser session and needs no pairing. If the server has a password, the app asks for it.

## Reminders

The app schedules the reminders on the device with `expo-notifications`. Nothing goes through a push service.

- `src/lib/reminders/plan.ts` turns the facts from `GET /api/households/:id/reminders` into notifications. It is pure, so the tests call it with a fixed time.
- `src/lib/reminders/sync.ts` gets the facts, makes the plan and schedules it. It schedules again only when the plan changes.
- `src/components/ReminderSync.tsx` runs the sync when the app opens, when it comes to the front, and after each saved change.
- `src/lib/reminders/background.native.ts` asks iOS and Android to run the sync in the background.
- The web app has no reminders. A browser cannot show a notification at a set time.

The reminders need a development build or a store build. Expo Go does not run the background task.

**Try the demo** starts the app with sample data and no server. The demo keeps changes only until the app closes. App Review uses the demo.

## Quick refuel

The screen `src/app/refuel.tsx` records a fill-up at the pump. It takes a photo of the odometer and a photo of the pump. The phone reads the numbers, and the person checks them before the save.

- To open it, hold the app icon and tap **Quick refuel**. On Android, you can drag that shortcut to the home screen.
- The **Quick refuel** widget also opens it. Add the widget to the Home Screen or the Lock Screen on iOS, or to the home screen on Android.
- The link `tuis://refuel?vehicle=1` opens it for one vehicle. Write the link to an NFC tag in the car. The vehicle screen shows the link.
- `src/lib/refuel/read.ts` finds the numbers in the text of the photos. It prefers three numbers that agree: litres × price = cost.
- `src/lib/refuel/queue.ts` keeps each fill-up on the device until the server has it. Each fill-up has an ID, so the server saves it one time.
- `modules/tuis-native` is a small native module. It reads the text with Apple Vision on iOS and with Google ML Kit on Android. It also gives the app the quick action on iOS.
- On Android, that module also closes a connection that died, for example after a VPN change. See `TuisNativePackage.kt`.
- `plugins/withRefuelShortcut.js` adds the shortcut on Android.
- `src/widgets/` has the widget, with one file for each platform. The `expo-widgets` plugin in `app.json` builds it into the app. The code of a widget runs without the app, so it cannot use hooks, imports or the theme.
- The web app has the form, but no photos.

The "Native build" workflow compiles both apps when the native code changes.

## Layout

The app has three layouts:

| Width | Navigation | Content |
|---|---|---|
| Less than 600 px | Tabs at the bottom: Home, Chores, Shopping, Meals and More | One column |
| 600 px to 1023 px | A rail of icons at the left | One column, 720 px maximum |
| 1024 px or more | A side bar with labels at the left | Two columns. Recipes show the list and the recipe together. The meal week is a grid. |

`useLayoutClass()` in `src/lib/theme.ts` gives the layout for the window width.

## Files

| Path | Contents |
|---|---|
| `src/app/` | The screens. Expo Router makes a route from each file. |
| `src/api/` | The API types, the endpoints, the HTTP transport and the TanStack Query hooks |
| `src/demo/` | The demo server and its sample data. `server.ts` has the core routes. Each area module in `areas.ts` adds its own routes. |
| `src/lib/` | The connection, the identity, the dates, the theme and the storage |
| `src/components/` | The shared controls and the chore, recipe and navigation components |
| `tests/` | The unit tests |
| `modules/`, `plugins/` | The native code of the app |
| `e2e/` | The web tests. They use the demo server. |

The server rules for next due dates are in `src/lib/nextDue.ts`. The ingredient rules are in `src/lib/ingredients.ts`. Each file is a copy of a server file. If you change the server file, change the copy.

## Tests

```bash
npm run typecheck
npm run lint
npm test
npm run build:web && npm run test:e2e:web
```

`tests/live.test.ts` checks the API client against a live server. It changes data, so use a test server:

```bash
TUIS_LIVE_SERVER=http://127.0.0.1:3001 npx vitest run tests/live.test.ts
```

## Release

The app uses EAS. The bundle ID is `com.lukeboyle.tuis`.

`store/RELEASE.md` gives the steps for both stores. `store/listing.md` has the text of the store pages and the notes for App Review. The privacy policy is `PRIVACY.md` in the root of the repo.

## Screenshots for the README

`scripts/docs-screenshots.mjs` saves all the images in `docs/screenshots`. It uses the web build with the demo and a fixed date. Run these commands in `apps/mobile` after you change a screen:

```bash
npm run build:web
node scripts/docs-screenshots.mjs          # All the images
node scripts/docs-screenshots.mjs stats    # Only the images with "stats" in the name
```

Look at the images before you commit them. `store/screenshots/README.md` describes the images for the app stores.
