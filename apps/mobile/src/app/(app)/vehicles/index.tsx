import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import { useVehicles } from '@/api/vehicles'
import { QueuedFills } from '@/components/refuel/QueuedFills'
import { Button, EmptyState, ErrorState, Field, Loading, Muted, Row, Screen } from '@/components/ui'
import { VehicleCard } from '@/components/vehicles/VehicleCard'
import { VehicleDetail } from '@/components/vehicles/VehicleDetail'
import { VehicleFormSheet } from '@/components/vehicles/VehicleForm'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

export default function VehiclesScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const { width } = useWindowDimensions()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300)
    return () => clearTimeout(t)
  }, [search])
  const vehicles = useVehicles(debounced)
  const list = vehicles.data ?? []
  const split = layout === 'expanded'
  const selected = picked !== null && list.some((v) => v.id === picked) ? picked : split ? (list[0]?.id ?? null) : null

  const open = (id: number) => (split ? setPicked(id) : router.push({ pathname: '/vehicles/[id]', params: { id: String(id) } }, KEEP_MAIN))

  const listView = (
    <>
      <Row>
        <View style={{ flex: 1 }}>
          <Field placeholder="Search vehicles" value={search} onChangeText={setSearch} accessibilityLabel="Search vehicles" autoCapitalize="none" />
        </View>
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-vehicle" />
      </Row>
      {list.length > 0 && <Button label="Quick refuel" kind="secondary" icon="camera-outline" onPress={() => router.push(selected ? { pathname: '/refuel', params: { vehicle: String(selected) } } : '/refuel')} testID="quick-refuel" />}
      <QueuedFills />
      {vehicles.isPending ? (
        <Loading />
      ) : vehicles.isError ? (
        <ErrorState error={vehicles.error} onRetry={() => vehicles.refetch()} />
      ) : list.length === 0 ? (
        search ? (
          <EmptyState icon="search-outline" title="No vehicles match" body="Search by name, make, model or rego." />
        ) : (
          <EmptyState icon="car-outline" title="No vehicles yet" body="Add a vehicle to record fuel, services and rego dates." action={<Button label="Add a vehicle" icon="add" onPress={() => setCreating(true)} />} />
        )
      ) : (
        <View style={layout === 'medium' ? { gap: space.sm, flexDirection: 'row', flexWrap: 'wrap' } : { gap: space.sm }}>
          {list.map((v) => (
            <View key={v.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <VehicleCard vehicle={v} selected={split && v.id === selected} onPress={() => open(v.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <VehicleFormSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={(id) => open(id)} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={vehicles.isRefetching} onRefresh={() => vehicles.refetch()}>
        {listView}
        {form}
      </Screen>
    )
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 360 }}>
        <Screen refreshing={vehicles.isRefetching} onRefresh={() => vehicles.refetch()}>
          {listView}
        </Screen>
      </View>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, maxWidth: 1200, gap: space.lg }}>
          {selected ? <VehicleDetail key={selected} id={selected} columns={width >= 1360} onDeleted={() => setPicked(null)} /> : <Muted>Choose a vehicle.</Muted>}
        </ScrollView>
      </View>
      {form}
    </View>
  )
}
