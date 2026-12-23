import { useEffect, useState } from 'react'
import { Linking, Pressable, View } from 'react-native'
import { useApi } from '@/api/hooks'
import { Ionicons } from '@expo/vector-icons'
import { Button, Card, Chip, ChipRow, Divider, Muted, Text } from '@/components/ui'
import { useIdentity } from '@/lib/identity'
import { permissionState, remindersSupported, requestPermission, sendTestReminder, type PermissionState } from '@/lib/reminders/device'
import { savePrefs, useReminderPrefs, useSyncState } from '@/lib/reminders/prefs'
import { syncReminders } from '@/lib/reminders/sync'
import { space, useColors } from '@/lib/theme'
import { Notice, SectionTitle, showError } from './shared'

const CHORE_TIMES = ['06:30', '07:00', '07:30', '08:00', '08:30', '09:00']
const LEAD_DAYS = [
  { days: 30, label: '30 days before' },
  { days: 14, label: '14 days before' },
  { days: 7, label: '7 days before' },
  { days: 1, label: '1 day before' },
  { days: 0, label: 'On the day' },
]

function ToggleRow({ title, body, checked, onToggle, testID }: { title: string; body?: string; checked: boolean; onToggle: () => void; testID?: string }) {
  const c = useColors()
  return (
    <Pressable onPress={onToggle} testID={testID} role="switch" aria-checked={checked} accessibilityLabel={title} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        {body ? <Muted>{body}</Muted> : null}
      </View>
      <View aria-hidden style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: checked ? c.accent : c.muted, backgroundColor: checked ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {checked && <Ionicons name="checkmark" size={16} color={c.accentInk} />}
      </View>
    </Pressable>
  )
}

function timeText(iso: string) {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** The reminders of this device: meal prep steps, the chores of the day, and the house dates. */
export function RemindersSection() {
  const api = useApi()
  const { user, household } = useIdentity()
  const prefs = useReminderPrefs()
  const state = useSyncState()
  const [permission, setPermission] = useState<PermissionState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (remindersSupported) void permissionState().then(setPermission)
  }, [prefs.enabled])

  if (!remindersSupported) {
    return (
      <View style={{ gap: space.lg }}>
        <SectionTitle title="Reminders" body="Tuis can remind you to prepare a meal, do your chores, and renew the rego." />
        <Notice icon="phone-portrait-outline" title="Use the app on your phone" body="Reminders are in the Tuis app for iPhone, iPad and Android. A browser cannot show a reminder at a set time. In a browser, use the calendar feed." />
      </View>
    )
  }

  const turnOn = async () => {
    if (!(await requestPermission())) {
      setPermission(await permissionState())
      return
    }
    setPermission('granted')
    savePrefs({ enabled: true })
  }

  const updateNow = async () => {
    if (!household) return
    setBusy(true)
    try {
      await syncReminders(api, { householdId: household.id, userId: user?.id ?? null })
    } catch (error) {
      showError('Tuis could not update the reminders', error)
    } finally {
      setBusy(false)
    }
  }

  const toggleLead = (days: number) => {
    const set = new Set(prefs.houseLeadDays)
    if (set.has(days)) set.delete(days)
    else set.add(days)
    savePrefs({ houseLeadDays: [...set].sort((a, b) => b - a) })
  }

  let status = ''
  if (state.at) status = `${state.count === 1 ? '1 reminder is' : `${state.count} reminders are`} set for the next 14 days. Last update at ${timeText(state.at)}.`

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Reminders" body="Tuis can remind you to prepare a meal, do your chores, and renew the rego. The reminders are for this device only." />

      <Card>
        <ToggleRow
          title="Reminders on this device"
          body={prefs.enabled ? `For ${user?.name ?? 'you'} in ${household?.name ?? 'this household'}.` : 'Turn on to get reminders.'}
          checked={prefs.enabled}
          onToggle={() => (prefs.enabled ? savePrefs({ enabled: false }) : void turnOn())}
          testID="reminders-enabled"
        />
      </Card>

      {permission === 'denied' && (
        <Notice icon="notifications-off-outline" tone="error" title="Notifications are off for Tuis" body="Turn on notifications for Tuis in the settings of this device. Then come back here.">
          <Button label="Open the settings" kind="secondary" icon="settings-outline" onPress={() => void Linking.openSettings()} />
        </Notice>
      )}

      {prefs.enabled && (
        <>
          {state.unsupported && <Notice icon="cloud-offline-outline" tone="error" title="Update your Tuis server" body="Your Tuis server is older than the reminders. Update the server, then tap Update now." />}
          {state.error && !state.unsupported && <Notice icon="warning-outline" tone="error" title="The last update did not work" body={`${state.error} The reminders that are set stay set.`} />}

          <Card>
            <ToggleRow title="Meal prep" body="The prep steps of the recipes on the meal plan, for example: take the beef out of the freezer. Add the steps to a recipe when you edit it." checked={prefs.mealPrep} onToggle={() => savePrefs({ mealPrep: !prefs.mealPrep })} testID="reminders-meal-prep" />
            <Divider />
            <ToggleRow title="Chores each morning" body="A list of the chores for the day and the late chores." checked={prefs.chores} onToggle={() => savePrefs({ chores: !prefs.chores })} testID="reminders-chores" />
            {prefs.chores && (
              <View style={{ gap: space.sm }}>
                <Muted>Time</Muted>
                <ChipRow>
                  {CHORE_TIMES.map((t) => (
                    <Chip key={t} label={t} selected={prefs.choreTime === t} onPress={() => savePrefs({ choreTime: t })} />
                  ))}
                </ChipRow>
                <ToggleRow title="Only my chores" body={`The chores of ${user?.name ?? 'this person'} and the chores with no person.`} checked={prefs.choresMineOnly} onToggle={() => savePrefs({ choresMineOnly: !prefs.choresMineOnly })} />
              </View>
            )}
            <Divider />
            <ToggleRow title="Renewals, bills and warranties" body="Recurring costs, rego, insurance and warranties. Each recurring cost has its own reminder time." checked={prefs.house} onToggle={() => savePrefs({ house: !prefs.house })} testID="reminders-house" />
            {prefs.house && (
              <ChipRow>
                {LEAD_DAYS.map((l) => (
                  <Chip key={l.days} label={l.label} selected={prefs.houseLeadDays.includes(l.days)} onPress={() => toggleLead(l.days)} />
                ))}
              </ChipRow>
            )}
          </Card>

          <Card>
            {status ? <Text testID="reminders-status">{status}</Text> : <Muted>Tuis sets the reminders when the app opens, after each change, and now and then in the background. A change on another device arrives at the next update.</Muted>}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <Button label="Update now" kind="secondary" icon="refresh" busy={busy} onPress={() => void updateNow()} testID="reminders-update" />
              <Button label="Send a test reminder" kind="secondary" icon="notifications-outline" onPress={() => void sendTestReminder().catch((e) => showError('Tuis could not send the test', e))} />
            </View>
          </Card>
        </>
      )}
    </View>
  )
}
