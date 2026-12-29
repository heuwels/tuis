import { useQueryClient } from '@tanstack/react-query'
import { useRouter, type Href } from 'expo-router'
import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useApi } from '@/api/hooks'
import { useIdentity } from '@/lib/identity'
import { startBackgroundSync, stopBackgroundSync } from '@/lib/reminders/background'
import { onReminderOpened, remindersSupported } from '@/lib/reminders/device'
import { useReminderPrefs } from '@/lib/reminders/prefs'
import { syncReminders } from '@/lib/reminders/sync'
import { KEEP_MAIN } from '@/lib/nav'

/**
 * Keeps the reminders on this device up to date. It makes the plan again
 * when the app opens, when it comes back to the front, and a moment after
 * each change that the app saves. It shows nothing.
 */
export function ReminderSync() {
  const api = useApi()
  const router = useRouter()
  const client = useQueryClient()
  const { user, household } = useIdentity()
  const prefs = useReminderPrefs()
  const householdId = household?.id ?? 0
  const userId = user?.id ?? null

  const sync = useCallback(() => {
    if (!remindersSupported || !householdId) return
    void syncReminders(api, { householdId, userId }, prefs).catch(() => {})
  }, [api, householdId, userId, prefs])

  useEffect(sync, [sync])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync()
    })
    return () => sub.remove()
  }, [sync])

  // A saved change (a meal, a recipe, a chore done) can change the plan.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (!remindersSupported) return
    const unsubscribe = client.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.mutation.state.status !== 'success') return
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(sync, 1500)
    })
    return () => {
      unsubscribe()
      if (timer.current) clearTimeout(timer.current)
    }
  }, [client, sync])

  useEffect(() => {
    void (prefs.enabled ? startBackgroundSync() : stopBackgroundSync())
  }, [prefs.enabled])

  useEffect(() => onReminderOpened((url) => router.push(url as Href, KEEP_MAIN)), [router])

  return null
}
