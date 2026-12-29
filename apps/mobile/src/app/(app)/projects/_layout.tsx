import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

// A link to a page in this area keeps the main page under it. See src/lib/nav.ts.
export const unstable_settings = { initialRouteName: 'index' }

export default function ProjectsLayout() {
  return (
    <AreaStack title="Projects">
      <Stack.Screen name="timeline" options={{ title: 'Timeline' }} />
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
