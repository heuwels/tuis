import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function TogetherLayout() {
  return (
    <AreaStack title="Together">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
