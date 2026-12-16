import { useLocalSearchParams, useRouter } from 'expo-router'
import { ActivityDetail } from '@/components/together/ActivityDetail'
import { Screen } from '@/components/ui'

export default function ActivityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const back = () => (router.canGoBack() ? router.back() : router.replace('/together'))
  return (
    <Screen>
      <ActivityDetail id={Number(id)} onDeleted={back} />
    </Screen>
  )
}
