import { Stack } from 'expo-router'
import { AreaStack } from '@/components/AreaStack'

export default function RecipesLayout() {
  return (
    <AreaStack title="Recipes">
      <Stack.Screen name="[id]" options={{ title: '' }} />
    </AreaStack>
  )
}
