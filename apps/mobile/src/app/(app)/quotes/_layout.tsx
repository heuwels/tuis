import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function QuotesLayout() {
  return (
    <AreaStack title="Quotes">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
