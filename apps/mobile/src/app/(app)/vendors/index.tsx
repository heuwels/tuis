import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useVendors, type Vendor } from '@/api/house'
import { SearchField, SplitView } from '@/components/appliances/shared'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen } from '@/components/ui'
import { VendorCard } from '@/components/vendors/VendorCard'
import { VendorDetail } from '@/components/vendors/VendorDetail'
import { VendorFormSheet } from '@/components/vendors/VendorForm'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/** The server searches the name and the notes. The app also searches the category and the phone number. */
function matches(v: Vendor, text: string) {
  const t = text.trim().toLowerCase()
  return !t || [v.name, v.notes, v.category, v.phone].some((x) => x?.toLowerCase().includes(t))
}

export default function VendorsScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const vendors = useVendors()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)

  const all = useMemo(() => [...(vendors.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [vendors.data])
  const categories = useMemo(() => Array.from(new Set(all.map((v) => v.category).filter((x): x is string => !!x))).sort(), [all])
  const list = all.filter((v) => (!category || v.category === category) && matches(v, search))

  const split = layout === 'expanded'
  const selected = picked && list.some((v) => v.id === picked) ? picked : split ? (list[0]?.id ?? null) : null
  const open = (id: number) => (split ? setPicked(id) : router.push(`/vendors/${id}` as Href, KEEP_MAIN))
  const filtered = !!search.trim() || !!category

  const listView = (
    <>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search vendors" />
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-vendor" />
      </Row>
      {categories.length > 0 && (
        <ChipRow>
          <Chip label="All" selected={!category} onPress={() => setCategory(null)} />
          {categories.map((cat) => (
            <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(category === cat ? null : cat)} />
          ))}
        </ChipRow>
      )}
      {vendors.isPending ? (
        <Loading />
      ) : vendors.isError ? (
        <ErrorState error={vendors.error} onRetry={() => vendors.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="construct-outline"
          title={filtered ? 'No vendors match' : 'No vendors yet'}
          body={filtered ? 'Change the search or the category.' : 'Add the tradespeople and services that you use.'}
          action={filtered ? undefined : <Button label="Add a vendor" icon="add" onPress={() => setCreating(true)} />}
        />
      ) : (
        <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
          {list.map((v) => (
            <View key={v.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <VendorCard vendor={v} selected={split && v.id === selected} onPress={() => open(v.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <VendorFormSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={open} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={vendors.isRefetching} onRefresh={() => vendors.refetch()}>
        {listView}
        {form}
      </Screen>
    )
  }
  return (
    <SplitView
      list={listView}
      refreshing={vendors.isRefetching}
      onRefresh={() => vendors.refetch()}
      detail={selected ? <VendorDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose a vendor.</Muted>}>
      {form}
    </SplitView>
  )
}
