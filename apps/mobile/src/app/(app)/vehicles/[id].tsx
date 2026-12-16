import { useLocalSearchParams, useRouter } from 'expo-router'
import { Screen } from '@/components/ui'
import { VehicleDetail } from '@/components/vehicles/VehicleDetail'
import { useLayoutClass } from '@/lib/theme'

export default function VehicleScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const { id } = useLocalSearchParams<{ id: string }>()
  const wide = layout === 'expanded'
  return (
    <Screen wide={wide} contentStyle={wide ? { maxWidth: 1200 } : undefined}>
      <VehicleDetail id={Number(id)} columns={wide} onDeleted={() => (router.canGoBack() ? router.back() : router.replace('/vehicles'))} />
    </Screen>
  )
}
