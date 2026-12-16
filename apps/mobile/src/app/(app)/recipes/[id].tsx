import { useLocalSearchParams, useRouter } from 'expo-router'
import { RecipeDetail } from '@/components/recipes/RecipeDetail'
import { Screen } from '@/components/ui'

export default function RecipeScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <RecipeDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
