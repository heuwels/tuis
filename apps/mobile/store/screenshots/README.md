# Store screenshots

Upload the files in their order. They are slices of one wide picture, so the order matters.

- `ios/`: App Store, 6.9-inch iPhone, 1320 × 2868.
- `ios-6.3/`: App Store, 6.3-inch iPhone, 1206 × 2622. Use this set if App Store Connect asks for that display.
- `ipad/`: App Store, 13-inch iPad, 2752 × 2064. Google Play also accepts this set for tablets.
- `play/`: Google Play, phone, 1080 × 1920.

## How to make them again

The raw screens come from the web build of the app, with the demo. `capture.mjs` saves them in `raw/` with a fixed date. `compose.cjs` then adds the frames, the status bar and the headlines.

Run these commands in `apps/mobile`:

```bash
npm run build:web
npm install --no-save sharp
node store/screenshots/capture.mjs
node store/screenshots/compose.cjs store/screenshots/config.json store/screenshots
```

`config.json` holds the colours, the headlines and the order of the screens. Look at each picture before you upload it.
