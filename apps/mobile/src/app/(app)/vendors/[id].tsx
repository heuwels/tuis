import { useLocalSearchParams, useRouter } from 'expo-router'
import { VendorDetail } from '@/components/vendors/VendorDetail'
import { Screen } from '@/components/ui'

export default function VendorScreen() {
  const router = useRouter()
  const { id } = useLocalSearchParams<{ id: string }>()
  return (
    <Screen>
      <VendorDetail id={Number(id)} onDeleted={() => router.back()} />
    </Screen>
  )
}
