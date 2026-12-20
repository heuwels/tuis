import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function ProjectsLayout() {
  return (
    <AreaStack title="Projects">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
