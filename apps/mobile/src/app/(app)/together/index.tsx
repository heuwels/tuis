import { useRouter, type Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { useActivities, type Activity } from '@/api/together'
import { ActivityDetail } from '@/components/together/ActivityDetail'
import { ActivityFormSheet } from '@/components/together/ActivityForm'
import { ImportExportSheet } from '@/components/together/ImportExportSheet'
import { ACTIVITY_CATEGORIES, ACTIVITY_STATUSES, CATEGORY_FILTER_LABELS, groupByStatus, STATUS_LABELS, summary } from '@/components/together/logic'
import { CATEGORY_ICONS } from '@/components/together/meta'
import { ActivityCard } from '@/components/together/parts'
import { Button, Card, Chip, ChipRow, EmptyState, ErrorState, Field, IconButton, Loading, Muted, Row, Screen, SectionHeader, Text } from '@/components/ui'
import { space, useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

const SECTION_TITLES: Record<string, string> = { planned: 'Planned', wishlist: 'Wishlist', completed: 'Done together' }

function summaryText(list: Activity[]): string {
  const s = summary(list)
  if (!s.total) return 'Collect the places, meals and films that you want to share.'
  const parts = [s.planned && `${s.planned} planned`, s.wishlist && `${s.wishlist} on the wishlist`, s.completed && `${s.completed} done together`].filter(Boolean)
  return `${parts.join(' · ')}.`
}

export default function TogetherScreen() {
  const router = useRouter()
  const c = useColors()
  const layout = useLayoutClass()
  const [category, setCategory] = useState<string | null>(null)
  const [status, setStatus] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<number | null>(null)
  const [adding, setAdding] = useState(0)
  const [transfer, setTransfer] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setQ(search), 300)
    return () => clearTimeout(t)
  }, [search])

  const all = useActivities()
  const filtered = !!(category || status || q.trim())
  const listQuery = useActivities({ category, status, q })
  const list = listQuery.data ?? []
  const split = layout === 'expanded'
  const selected = picked !== null && list.some((a) => a.id === picked) ? picked : split ? (list[0]?.id ?? null) : null

  const open = (id: number) => (split ? setPicked(id) : router.push(`/together/${id}` as Href, KEEP_MAIN))

  const cards = (items: Activity[]) => (
    <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
      {items.map((a) => (
        <View key={a.id} style={layout === 'medium' ? { width: '49%', flexGrow: 1 } : undefined}>
          <ActivityCard activity={a} selected={split && a.id === selected} onPress={() => open(a.id)} />
        </View>
      ))}
    </View>
  )

  const listView = (
    <>
      <Card style={{ backgroundColor: c.accentSoft, borderColor: c.accentSoft }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="heading">Our list</Text>
            <Muted>{all.data ? summaryText(all.data) : ' '}</Muted>
          </View>
          <IconButton icon="swap-vertical-outline" label="Import or export" onPress={() => setTransfer((n) => n + 1)} color={c.accent} />
        </Row>
        <Button label="Add an idea" icon="add" onPress={() => setAdding((n) => n + 1)} testID="new-activity" />
      </Card>

      <ChipRow>
        <Chip label="All" icon="heart-outline" selected={!category} onPress={() => setCategory(null)} />
        {ACTIVITY_CATEGORIES.map((cat) => (
          <Chip key={cat} label={CATEGORY_FILTER_LABELS[cat]} icon={CATEGORY_ICONS[cat]} selected={category === cat} onPress={() => setCategory(category === cat ? null : cat)} />
        ))}
      </ChipRow>
      <Field placeholder="Search our list" value={search} onChangeText={setSearch} accessibilityLabel="Search our list" />
      <ChipRow>
        <Chip label="Any status" selected={!status} onPress={() => setStatus(null)} />
        {ACTIVITY_STATUSES.map((s) => (
          <Chip key={s} label={STATUS_LABELS[s]} selected={status === s} onPress={() => setStatus(status === s ? null : s)} />
        ))}
      </ChipRow>

      {listQuery.isPending ? (
        <Loading />
      ) : listQuery.isError ? (
        <ErrorState error={listQuery.error} onRetry={() => listQuery.refetch()} />
      ) : list.length === 0 ? (
        filtered ? (
          <EmptyState icon="search-outline" title="Nothing matches" body="Change the filters or the search." />
        ) : (
          <EmptyState icon="heart-outline" title="Your list is empty" body="Add a place, a meal or a film to share." action={<Button label="Add the first idea" icon="add" onPress={() => setAdding((n) => n + 1)} />} />
        )
      ) : status ? (
        cards(list)
      ) : (
        groupByStatus(list).map((g) => (
          <View key={g.status} style={{ gap: space.sm }}>
            <SectionHeader title={SECTION_TITLES[g.status] ?? g.status} count={g.items.length} />
            {cards(g.items)}
          </View>
        ))
      )}
    </>
  )

  const sheets = (
    <>
      <ActivityFormSheet key={`add-${adding}`} open={adding > 0} onClose={() => setAdding(0)} onSaved={(id) => split && setPicked(id)} />
      <ImportExportSheet key={`io-${transfer}`} open={transfer > 0} onClose={() => setTransfer(0)} />
    </>
  )

  const refresh = () => {
    void all.refetch()
    void listQuery.refetch()
  }

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={listQuery.isRefetching} onRefresh={refresh}>
        {listView}
        {sheets}
      </Screen>
    )
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 400 }}>
        <Screen refreshing={listQuery.isRefetching} onRefresh={refresh}>
          {listView}
        </Screen>
      </View>
      <View style={{ flex: 1, borderLeftWidth: 1, borderLeftColor: c.line }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, maxWidth: 760, gap: space.lg }}>
          {selected ? <ActivityDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose an idea from the list.</Muted>}
        </ScrollView>
      </View>
      {sheets}
    </View>
  )
}
