import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function FinanceLayout() {
  return (
    <AreaStack title="Finance">
      <Stack.Screen name="recurring/index" options={{ title: 'Recurring costs' }} />
      <Stack.Screen name="recurring/[id]" options={{ title: '' }} />
      <Stack.Screen name="property/index" options={{ title: 'Property' }} />
      <Stack.Screen name="property/[id]" options={{ title: '' }} />
      <Stack.Screen name="expenses" options={{ title: 'Expenses' }} />
    </AreaStack>
  )
}
