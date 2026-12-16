import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function VehiclesLayout() {
  return (
    <AreaStack title="Vehicles">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
