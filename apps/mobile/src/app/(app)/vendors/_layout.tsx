import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function VendorsLayout() {
  return (
    <AreaStack title="Vendors">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
