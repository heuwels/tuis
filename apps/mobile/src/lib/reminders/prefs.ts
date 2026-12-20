// The reminder settings of this device, in storage under "tuis:reminders".
import { useSyncExternalStore } from 'react'
import { getItem, setItem } from '@/lib/storage'
import { DEFAULT_PREFS, type ReminderPrefs } from './plan'

const KEY = 'tuis:reminders'
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: ReminderPrefs } | undefined

export function readPrefs(): ReminderPrefs {
  const raw = getItem(KEY)
  if (cache && cache.raw === raw) return cache.value
  let value = DEFAULT_PREFS
  if (raw) {
    try {
      value = { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<ReminderPrefs>) }
    } catch {
      // Use the defaults.
    }
  }
  cache = { raw, value }
  return value
}

export function savePrefs(change: Partial<ReminderPrefs>) {
  setItem(KEY, JSON.stringify({ ...readPrefs(), ...change }))
  for (const l of listeners) l()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useReminderPrefs(): ReminderPrefs {
  return useSyncExternalStore(subscribe, readPrefs, readPrefs)
}

// The state of the last sync, for the Settings screen.
const STATE_KEY = 'tuis:reminders:state'

export interface SyncState {
  /** When the app last made the plan (ISO time). */
  at: string | null
  count: number
  /** The server does not have the reminders route (older than December 2026). */
  unsupported?: boolean
  error?: string
}

export function readSyncState(): SyncState {
  try {
    return { at: null, count: 0, ...(JSON.parse(getItem(STATE_KEY) ?? '{}') as Partial<SyncState>) }
  } catch {
    return { at: null, count: 0 }
  }
}

export function saveSyncState(state: SyncState) {
  setItem(STATE_KEY, JSON.stringify(state))
  for (const l of listeners) l()
}

export function useSyncState(): SyncState {
  const raw = useSyncExternalStore(subscribe, () => getItem(STATE_KEY), () => getItem(STATE_KEY))
  return raw ? readSyncState() : { at: null, count: 0 }
}
