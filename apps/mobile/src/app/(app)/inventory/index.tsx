import { Ionicons } from '@expo/vector-icons'
import { useMemo, useState } from 'react'
import { Pressable, View } from 'react-native'
import { useInventory, type InventoryItem } from '@/api/inventory'
import { SearchField } from '@/components/appliances/shared'
import { InventorySheet } from '@/components/site/InventorySheet'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen, SectionHeader, Text } from '@/components/ui'
import { byPlace } from '@/lib/site/labels'
import { space, useColors, useLayoutClass } from '@/lib/theme'

function ItemRow({ item, onPress }: { item: InventoryItem; onPress: () => void }) {
  const c = useColors()
  const detail = [item.spot, item.quantity !== null && item.quantity !== 1 ? `${item.quantity}${item.unit ? ` ${item.unit}` : ''}` : null, item.category].filter(Boolean).join(' · ')
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={item.name} style={({ pressed }) => [{ paddingVertical: space.sm, gap: 2 }, pressed && { opacity: 0.7 }]} testID={`inventory-${item.id}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {item.name}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={c.muted} />
      </Row>
      {detail ? <Muted>{detail}</Muted> : null}
    </Pressable>
  )
}

export default function InventoryScreen() {
  const layout = useLayoutClass()
  const inventory = useInventory()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [sheet, setSheet] = useState<{ item?: InventoryItem } | null>(null)

  const all = useMemo(() => inventory.data ?? [], [inventory.data])
  const categories = [...new Set(all.map((i) => i.category).filter((x): x is string => !!x))].sort()
  const text = search.trim().toLowerCase()
  const list = all.filter((i) => (!category || i.category === category) && (!text || [i.name, i.category, i.spot, i.notes, i.place].some((v) => v?.toLowerCase().includes(text))))

  return (
    <Screen wide={layout !== 'compact'} refreshing={inventory.isRefetching} onRefresh={() => inventory.refetch()}>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search the inventory" />
        <Button label="Add" icon="add" onPress={() => setSheet({})} testID="inventory-add" />
      </Row>
      {categories.length > 1 && (
        <ChipRow>
          <Chip label={`All · ${all.length}`} selected={!category} onPress={() => setCategory(null)} />
          {categories.map((cat) => (
            <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </ChipRow>
      )}
      {inventory.isPending ? (
        <Loading />
      ) : inventory.isError ? (
        <ErrorState error={inventory.error} onRetry={() => inventory.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="cube-outline"
          title={all.length === 0 ? 'Nothing here yet' : 'Nothing matches'}
          body={all.length === 0 ? 'Keep a list of your tools and gear, and where they are. Claude reads it to answer "where is the drill?" and to plan projects.' : 'Change the search or the category.'}
          action={all.length === 0 ? <Button label="Add a thing" icon="add" onPress={() => setSheet({})} /> : undefined}
        />
      ) : (
        byPlace(list).map((g) => (
          <View key={g.place}>
            <SectionHeader title={g.place} count={g.items.length} />
            {g.items.map((i) => (
              <ItemRow key={i.id} item={i} onPress={() => setSheet({ item: i })} />
            ))}
          </View>
        ))
      )}
      {sheet && <InventorySheet key={sheet.item?.id ?? 'new'} item={sheet.item} onClose={() => setSheet(null)} />}
    </Screen>
  )
}
