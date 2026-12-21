// Adds the "Quick refuel" shortcut to the app icon on Android. A person can
// also drag the shortcut to the home screen. On iOS, the shortcut is in
// ios.infoPlist in app.json.
const fs = require('node:fs')
const path = require('node:path')
const { AndroidConfig, withAndroidManifest, withDangerousMod, withStringsXml } = require('expo/config-plugins')

const shortcuts = (pkg, scheme) => `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
  <shortcut
    android:shortcutId="refuel"
    android:enabled="true"
    android:icon="@drawable/shortcut_refuel"
    android:shortcutShortLabel="@string/shortcut_refuel">
    <intent
      android:action="android.intent.action.VIEW"
      android:targetPackage="${pkg}"
      android:targetClass="${pkg}.MainActivity"
      android:data="${scheme}://refuel" />
  </shortcut>
</shortcuts>
`

const icon = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="#2f5d46" android:pathData="M24,2a22,22 0,1 0,0 44a22,22 0,1 0,0 -44z" />
  <path android:fillColor="#f7f5f0" android:pathData="M24,11c0,0 -9,10.5 -9,16.5a9,9 0,0 0,18 0c0,-6 -9,-16.5 -9,-16.5z" />
</vector>
`

module.exports = function withRefuelShortcut(config) {
  config = withStringsXml(config, (c) => {
    c.modResults = AndroidConfig.Strings.setStringItem([{ $: { name: 'shortcut_refuel' }, _: 'Quick refuel' }], c.modResults)
    return c
  })
  config = withAndroidManifest(config, (c) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults)
    const name = 'android.app.shortcuts'
    activity['meta-data'] = (activity['meta-data'] ?? []).filter((m) => m.$['android:name'] !== name)
    activity['meta-data'].push({ $: { 'android:name': name, 'android:resource': '@xml/shortcuts' } })
    return c
  })
  return withDangerousMod(config, [
    'android',
    (c) => {
      const res = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res')
      const scheme = Array.isArray(c.scheme) ? c.scheme[0] : c.scheme
      for (const [file, text] of [['xml/shortcuts.xml', shortcuts(c.android.package, scheme)], ['drawable/shortcut_refuel.xml', icon]]) {
        fs.mkdirSync(path.dirname(path.join(res, file)), { recursive: true })
        fs.writeFileSync(path.join(res, file), text)
      }
      return c
    },
  ])
}
