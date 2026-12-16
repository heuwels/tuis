import { useLocalSearchParams, useRouter } from 'expo-router'
import { ApplianceDetail } from '@/components/appliances/ApplianceDetail'
import { Screen } from '@/components/ui'

export default function ApplianceScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <ApplianceDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
