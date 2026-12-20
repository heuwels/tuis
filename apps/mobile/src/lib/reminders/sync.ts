// Fetch the facts from the server, make the plan and schedule it. The app
// calls syncReminders() when it opens, after each change, and from the
// background task. Changes on another device arrive at the next sync.
import { ApiError } from '@/api/http'
import type { Api } from '@/api/endpoints'
import { getItem, setItem } from '@/lib/storage'
import { applyPlan, clearScheduled, remindersSupported } from './device'
import { deviceToday, planNotifications, planSignature, type ReminderPrefs } from './plan'
import { readPrefs, readSyncState, saveSyncState } from './prefs'

/** How many days ahead the app schedules. The background task and each open make the plan again. */
export const PLAN_DAYS = 14

const SIGNATURE_KEY = 'tuis:reminders:signature'
const CONTEXT_KEY = 'tuis:reminders:context'

export interface ReminderContext {
  householdId: number
  userId: number | null
}

/** The household and the person of the last sync in the app, for the background task. */
export function readContext(): ReminderContext | null {
  try {
    const value = JSON.parse(getItem(CONTEXT_KEY) ?? 'null') as ReminderContext | null
    return value && value.householdId > 0 ? value : null
  } catch {
    return null
  }
}

let running: Promise<void> | null = null

export async function syncReminders(api: Api, context: ReminderContext, prefs: ReminderPrefs = readPrefs(), now = new Date()): Promise<void> {
  if (!remindersSupported) return
  // One sync at a time. A second call waits for the first, then runs again.
  while (running) await running.catch(() => {})
  running = run(api, context, prefs, now)
  try {
    await running
  } finally {
    running = null
  }
}

async function run(api: Api, context: ReminderContext, prefs: ReminderPrefs, now: Date) {
  setItem(CONTEXT_KEY, JSON.stringify(context))

  if (!prefs.enabled) {
    if (getItem(SIGNATURE_KEY) !== null) {
      await clearScheduled()
      setItem(SIGNATURE_KEY, null)
    }
    saveSyncState({ at: null, count: 0 })
    return
  }

  let data
  try {
    data = await api.reminders.upcoming(context.householdId, deviceToday(now), PLAN_DAYS)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      saveSyncState({ at: now.toISOString(), count: 0, unsupported: true })
      return
    }
    // Keep the reminders that are scheduled. They are the best facts there are.
    saveSyncState({ ...readSyncState(), error: error instanceof Error ? error.message : 'The sync failed.' })
    return
  }

  const plan = planNotifications(data, prefs, context.userId, now)
  const signature = planSignature(plan)
  if (signature !== getItem(SIGNATURE_KEY)) {
    await applyPlan(plan)
    setItem(SIGNATURE_KEY, signature)
  }
  saveSyncState({ at: now.toISOString(), count: plan.length })
}

/** Forget the plan, for example when the device disconnects from the server. */
export async function resetReminders(): Promise<void> {
  await clearScheduled()
  setItem(SIGNATURE_KEY, null)
  setItem(CONTEXT_KEY, null)
  saveSyncState({ at: null, count: 0 })
}
