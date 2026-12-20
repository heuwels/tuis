import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

// A deep link, for example the return from the Google sign-in, keeps the index under it.
export const unstable_settings = { initialRouteName: 'index' }

export default function SettingsLayout() {
  return (
    <AreaStack title="Settings">
      <Stack.Screen name="people" options={{ title: '' }} />
      <Stack.Screen name="households" options={{ title: '' }} />
      <Stack.Screen name="pair" options={{ title: '' }} />
      <Stack.Screen name="tokens" options={{ title: '' }} />
      <Stack.Screen name="calendar" options={{ title: '' }} />
      <Stack.Screen name="feed" options={{ title: '' }} />
      <Stack.Screen name="reminders" options={{ title: '' }} />
      <Stack.Screen name="appearance" options={{ title: '' }} />
      <Stack.Screen name="about" options={{ title: '' }} />
    </AreaStack>
  )
}
