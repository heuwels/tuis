import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useAppliances, type Appliance } from '@/api/house'
import { ApplianceCard } from '@/components/appliances/ApplianceCard'
import { ApplianceDetail } from '@/components/appliances/ApplianceDetail'
import { ApplianceFormSheet } from '@/components/appliances/ApplianceForm'
import { Pill, SearchField, SplitView } from '@/components/appliances/shared'
import { warrantyStatus } from '@/components/appliances/warranty'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen } from '@/components/ui'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/** The same fields as the server search: name, brand and model. */
function matches(a: Appliance, text: string) {
  const t = text.trim().toLowerCase()
  return !t || [a.name, a.brand, a.model].some((v) => v?.toLowerCase().includes(t))
}

export default function AppliancesScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const appliances = useAppliances()
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)

  const all = useMemo(() => [...(appliances.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [appliances.data])
  const locations = useMemo(() => Array.from(new Set(all.map((a) => a.location).filter((l): l is string => !!l))).sort(), [all])
  const list = all.filter((a) => (!location || a.location === location) && matches(a, search))
  const soon = all.filter((a) => warrantyStatus(a.warrantyExpiry) === 'soon').length

  const split = layout === 'expanded'
  const selected = picked && list.some((a) => a.id === picked) ? picked : split ? (list[0]?.id ?? null) : null
  const open = (id: number) => (split ? setPicked(id) : router.push(`/appliances/${id}` as Href, KEEP_MAIN))
  const filtered = !!search.trim() || !!location

  const listView = (
    <>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search appliances" />
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-appliance" />
      </Row>
      {locations.length > 0 && (
        <ChipRow>
          <Chip label="All" selected={!location} onPress={() => setLocation(null)} />
          {locations.map((l) => (
            <Chip key={l} label={l} selected={location === l} onPress={() => setLocation(location === l ? null : l)} />
          ))}
        </ChipRow>
      )}
      {soon > 0 && !filtered && <Pill tone="warn" icon="alert-circle-outline" label={soon === 1 ? '1 warranty ends in the next 3 months' : `${soon} warranties end in the next 3 months`} />}
      {appliances.isPending ? (
        <Loading />
      ) : appliances.isError ? (
        <ErrorState error={appliances.error} onRetry={() => appliances.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="tv-outline"
          title={filtered ? 'No appliances match' : 'No appliances yet'}
          body={filtered ? 'Change the search or the location.' : 'Add an appliance to keep its warranty, manual and service history.'}
          action={filtered ? undefined : <Button label="Add an appliance" icon="add" onPress={() => setCreating(true)} />}
        />
      ) : (
        <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
          {list.map((a) => (
            <View key={a.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <ApplianceCard appliance={a} selected={split && a.id === selected} onPress={() => open(a.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <ApplianceFormSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={open} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={appliances.isRefetching} onRefresh={() => appliances.refetch()}>
        {listView}
        {form}
      </Screen>
    )
  }
  return (
    <SplitView
      list={listView}
      refreshing={appliances.isRefetching}
      onRefresh={() => appliances.refetch()}
      detail={selected ? <ApplianceDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose an appliance.</Muted>}>
      {form}
    </SplitView>
  )
}
