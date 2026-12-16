import { useLocalSearchParams, useRouter } from 'expo-router'
import { QuoteDetail } from '@/components/quotes/QuoteDetail'
import { Screen } from '@/components/ui'

export default function QuoteScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <QuoteDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
