import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { THEME_LABELS } from '@/components/settings/AppearanceSection'
import { SECTION_GROUPS, SETTINGS_SECTIONS, type SectionKey } from '@/components/settings/sections'
import { PersonBadge, useBrowserAccess } from '@/components/settings/shared'
import { Card, Muted, Row, Screen, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { useIdentity } from '@/lib/identity'
import { remindersSupported } from '@/lib/reminders/device'
import { useReminderPrefs } from '@/lib/reminders/prefs'
import { radius, space, useColors, useLayoutClass, useThemePreference } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

function useSummaries(): Record<SectionKey, string> {
  const id = useIdentity()
  const { connection } = useConnection()
  const access = useBrowserAccess()
  const theme = useThemePreference()
  const prefs = useReminderPrefs()
  const reminderSummary = !remindersSupported ? 'In the app for phones' : prefs.enabled ? 'On' : 'Off'
  const browser = access.allowed ? '' : 'Needs a browser on the server'
  let host = 'Demo'
  if (connection?.mode === 'server') {
    try {
      host = new URL(connection.server).host
    } catch {
      host = connection.server
    }
  }
  return {
    people: id.users.map((u) => u.name).join(', '),
    households: id.household?.name ?? '',
    pair: browser || 'Show a code for the app',
    tokens: browser || 'For the CLI and paired devices',
    calendar: browser || 'Put chores in a calendar',
    feed: 'Meals, chores and dates in any calendar',
    reminders: reminderSummary,
    appearance: THEME_LABELS[theme],
    about: host,
  }
}

function YouCard() {
  const id = useIdentity()
  if (!id.user) return null
  return (
    <Card>
      <Row gap={space.md}>
        <PersonBadge name={id.user.name} color={id.user.color} size={48} />
        <View style={{ flex: 1 }}>
          <Text variant="heading">{id.user.name}</Text>
          <Muted>{id.household ? `Household: ${id.household.name}` : 'No household'}</Muted>
        </View>
      </Row>
    </Card>
  )
}

function SectionList({ selected, onOpen }: { selected?: SectionKey; onOpen: (key: SectionKey) => void }) {
  const c = useColors()
  const summaries = useSummaries()
  return (
    <>
      {SECTION_GROUPS.map((group) => (
        <View key={group.key} style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }} role="heading" aria-level={2}>
            {group.title}
          </Text>
          <Card style={{ paddingVertical: space.xs, paddingHorizontal: space.xs, gap: 0 }}>
            {SETTINGS_SECTIONS.filter((s) => s.group === group.key).map((s, i) => {
              const active = selected === s.key
              return (
                <Pressable
                  key={s.key}
                  role="link"
                  aria-current={active ? 'page' : undefined}
                  accessibilityLabel={s.label}
                  testID={`settings-${s.key}`}
                  onPress={() => onOpen(s.key)}
                  style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
                    { borderRadius: radius.md, paddingHorizontal: space.md },
                    i > 0 && !active && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line },
                    active && { backgroundColor: c.accentSoft },
                    (pressed || hovered) && !active && { backgroundColor: c.surface2 },
                  ]}>
                  <Row gap={space.md} style={{ paddingVertical: space.md, minHeight: 44 }}>
                    <Ionicons name={s.icon} size={22} color={c.accent} />
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyStrong">{s.label}</Text>
                      {summaries[s.key] ? <Muted numberOfLines={1}>{summaries[s.key]}</Muted> : null}
                    </View>
                    {selected === undefined && <Ionicons name="chevron-forward" size={18} color={c.muted} />}
                  </Row>
                </Pressable>
              )
            })}
          </Card>
        </View>
      ))}
    </>
  )
}

/**
 * The index of the settings. On a phone or a tablet, each section opens as
 * its own screen. On a desktop, the list is on the left and the section is on
 * the right.
 */
export default function SettingsScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const [selected, setSelected] = useState<SectionKey>('people')

  if (layout !== 'expanded') {
    return (
      <Screen>
        <YouCard />
        <SectionList onOpen={(key) => router.push(`/settings/${key}` as Href, KEEP_MAIN)} />
      </Screen>
    )
  }

  const Section = SETTINGS_SECTIONS.find((s) => s.key === selected)!.Component
  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 340 }}>
        <Screen>
          <YouCard />
          <SectionList selected={selected} onOpen={setSelected} />
        </Screen>
      </View>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, maxWidth: 760, gap: space.lg, paddingBottom: space.xxl * 2 }} keyboardShouldPersistTaps="handled">
          <Section key={selected} />
        </ScrollView>
      </View>
    </View>
  )
}
