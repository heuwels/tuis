// Notifications on iOS and Android: expo-notifications schedules each
// reminder on the device. Nothing goes through a push service.
import * as Notifications from 'expo-notifications'
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications'
import { Platform } from 'react-native'
import type { PlannedNotification } from './plan'

export const remindersSupported = true

const CHANNEL = 'reminders'

// Show a reminder as a banner when Tuis is open too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
})

export type PermissionState = 'granted' | 'denied' | 'undetermined'

export async function permissionState(): Promise<PermissionState> {
  const p = await Notifications.getPermissionsAsync()
  if (p.granted || p.ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted'
  return p.canAskAgain ? 'undetermined' : 'denied'
}

/** Ask for permission. Returns true when the device allows notifications. */
export async function requestPermission(): Promise<boolean> {
  if ((await permissionState()) === 'granted') return true
  const p = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } })
  return p.granted
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Reminders',
    description: 'Meal prep, chores and house dates',
    importance: AndroidImportance.HIGH,
  })
}

/** Replace every scheduled Tuis notification with the plan. */
export async function applyPlan(plan: PlannedNotification[]): Promise<void> {
  await ensureChannel()
  await Notifications.cancelAllScheduledNotificationsAsync()
  for (const n of plan) {
    await Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { url: n.url } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL },
    })
  }
}

export async function clearScheduled(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync()
}

/** A reminder in 5 seconds, so the person can see how reminders look. */
export async function sendTestReminder(): Promise<void> {
  await ensureChannel()
  await Notifications.scheduleNotificationAsync({
    content: { title: 'Take the beef out of the freezer', body: 'For Beef stew tomorrow. (This is a test.)', data: { url: '/settings/reminders' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: CHANNEL },
  })
}

/** Call onOpen with the screen of each reminder that the person taps. */
export function onReminderOpened(onOpen: (url: string) => void): () => void {
  const open = (response: Notifications.NotificationResponse | null) => {
    const url = response?.notification.request.content.data?.url
    if (typeof url === 'string' && url.startsWith('/')) onOpen(url)
  }
  // The tap that started the app.
  open(Notifications.getLastNotificationResponse())
  const sub = Notifications.addNotificationResponseReceivedListener(open)
  return () => sub.remove()
}
