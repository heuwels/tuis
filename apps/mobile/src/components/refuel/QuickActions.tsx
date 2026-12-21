import { useRouter, type Href } from 'expo-router'
import { useEffect } from 'react'
import { AppState } from 'react-native'
import { onQuickAction, takeQuickAction } from '@/lib/refuel/photos'

/** Opens the screen of a quick action on the app icon (iOS). On Android, the shortcut is a link. */
export function QuickActions() {
  const router = useRouter()
  useEffect(() => {
    const open = () => {
      const path = /^tuis:\/\/+(.+)$/.exec(takeQuickAction() ?? '')?.[1]
      if (path) router.navigate(`/${path}` as Href)
    }
    open()
    const stop = onQuickAction(open)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') open()
    })
    return () => {
      stop()
      sub.remove()
    }
  }, [router])
  return null
}
