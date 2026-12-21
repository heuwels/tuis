import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function SiteLayout() {
  return (
    <AreaStack title="Site plan">
      <Stack.Screen name="photo" options={{ title: 'Move the photo' }} />
    </AreaStack>
  )
}
