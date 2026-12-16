import { useLocalSearchParams } from 'expo-router'
import { CalendarSection } from '@/components/settings/CalendarSection'
import { Screen } from '@/components/ui'

/** The Google sign-in comes back here with ?google=connected or ?google=error. */
export default function CalendarSettingsScreen() {
  const { google } = useLocalSearchParams<{ google?: string }>()
  return (
    <Screen>
      <CalendarSection result={google} />
    </Screen>
  )
}
