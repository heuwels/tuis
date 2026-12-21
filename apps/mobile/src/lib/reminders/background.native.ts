// The background task: iOS and Android wake the app now and then (at most
// every few hours, when the system allows) to make the plan again. Then a
// change on another device reaches this one without an open of the app.
// Import this file at the start of the app: the task must be defined before
// the system runs it.
import * as BackgroundTask from 'expo-background-task'
import * as TaskManager from 'expo-task-manager'
import { endpoints } from '@/api/endpoints'
import { httpTransport } from '@/api/http'
import { demoTransport } from '@/demo/server'
import { storageKeys } from '@/lib/connection'
import { sendWaitingFills } from '@/lib/refuel/send'
import { getItem, getSecret, storageReady } from '@/lib/storage'
import { readPrefs } from './prefs'
import { readContext, syncReminders } from './sync'

const TASK = 'tuis-reminders'

TaskManager.defineTask(TASK, async () => {
  try {
    await storageReady()
    const mode = getItem(storageKeys.mode)
    let transport = demoTransport()
    if (mode !== 'demo') {
      const server = getItem(storageKeys.server)
      if (mode !== 'server' || !server) return BackgroundTask.BackgroundTaskResult.Success
      const token = await getSecret(storageKeys.token)
      transport = httpTransport({ server, token })
      // The fill-ups that had no reception at the pump.
      await sendWaitingFills({ mode, server, token }, transport)
    }
    const context = readContext()
    if (!context || !readPrefs().enabled) return BackgroundTask.BackgroundTaskResult.Success
    await syncReminders(endpoints(transport), context)
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

/** Ask the system to run the task. Call it when reminders are on. */
export async function startBackgroundSync(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK)) return
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 * 3 })
  } catch {
    // The reminders still update each time the app opens.
  }
}

export async function stopBackgroundSync(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(TASK)) await BackgroundTask.unregisterTaskAsync(TASK)
  } catch {
    // Nothing to stop.
  }
}
