import { useLocalSearchParams } from 'expo-router'
import { PropertyView } from '@/components/finance/PropertyView'
import { Screen } from '@/components/ui'
import { useHouseholdId } from '@/lib/identity'
import { useLayoutClass } from '@/lib/theme'

export default function PropertyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const hid = useHouseholdId()
  const layout = useLayoutClass()
  return (
    <Screen wide={layout !== 'compact'}>
      <PropertyView key={id} hid={hid} id={Number(id)} />
    </Screen>
  )
}
