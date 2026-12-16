import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function AppliancesLayout() {
  return (
    <AreaStack title="Appliances">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
