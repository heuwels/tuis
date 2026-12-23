import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import app from '../app.json'

// The widgets run on their own on the phone. These tests check that app.json
// and the widget files agree. The "Native build" workflow compiles them.
const root = path.resolve(import.meta.dirname, '..')

interface WidgetConfig {
  name: string
  ios: { initialLayout: string }
  android: { initialLayout: string }
}
const plugin = app.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-widgets') as unknown as [string, { enableAndroid: boolean; widgets: WidgetConfig[] }]
const refuel = plugin[1].widgets[0]
const shortcut = app.expo.ios.infoPlist.UIApplicationShortcutItems[0].UIApplicationShortcutItemType

describe('the Quick refuel widget', () => {
  it.each(['ios', 'android'] as const)('has its name, its directive and the link of the shortcut on %s', (platform) => {
    const source = fs.readFileSync(path.resolve(root, refuel[platform].initialLayout), 'utf8')
    expect(source).toContain(`createWidget('${refuel.name}'`)
    expect(source).toMatch(/=> \{\n {2}'widget'\n/)
    expect(source).toContain(`'${shortcut}'`)
  })

  it('is on for Android, and uses the icon that the shortcut plugin makes', () => {
    expect(plugin[1].enableAndroid).toBe(true)
    const icon = /uri: '(\w+)'/.exec(fs.readFileSync(path.resolve(root, refuel.android.initialLayout), 'utf8'))?.[1]
    expect(fs.readFileSync(path.join(root, 'plugins/withRefuelShortcut.js'), 'utf8')).toContain(`drawable/${icon}.xml`)
  })
})
