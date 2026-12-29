import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useEquities, useProperties, type EquitySummary, type Property } from '@/api/finance'
import { money, percent, portfolio } from '@/components/finance/calc'
import { Metric, MetricGrid, Section } from '@/components/finance/parts'
import { PropertySheet } from '@/components/finance/PropertySheets'
import { useFinanceTones } from '@/components/finance/PropertyView'
import { Button, Card, EmptyState, ErrorState, Loading, Muted, ProgressBar, Row, Screen, Text } from '@/components/ui'
import { useHouseholdId } from '@/lib/identity'
import { useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

function PropertyCard({ property, equity, onPress }: { property: Property; equity: EquitySummary | undefined; onPress: () => void }) {
  const c = useColors()
  const tones = useFinanceTones()
  return (
    <Card onPress={onPress} accessibilityLabel={`${property.address}. ${equity ? `Equity ${money(equity.totalEquity)}` : ''}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ flex: 1 }}>
          <Ionicons name="home-outline" size={18} color={c.accent} />
          <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
            {property.address}
          </Text>
        </Row>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Row>
      {!equity ? (
        <Loading />
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <View>
              <Muted>Equity</Muted>
              <Text variant="heading" color={tones.equity} style={{ fontVariant: ['tabular-nums'] }}>
                {money(equity.totalEquity)}
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Muted>{`Value ${money(equity.currentValue)}`}</Muted>
              <Muted>{`Loan ${money(equity.loanBalance)}`}</Muted>
            </View>
          </Row>
          <ProgressBar value={equity.lvr ?? 0} color={tones.loan} />
          <Muted>{`Loan to value ${percent(equity.lvr)}${equity.currentRate !== null ? ` · Rate ${percent(equity.currentRate, 2)}` : ''}${equity.totalIncome > 0 ? ` · Yield ${percent(equity.grossYield)}` : ''}`}</Muted>
        </>
      )}
    </Card>
  )
}

/** The properties of the household: mortgages, values and rent. */
export default function PropertiesScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const tones = useFinanceTones()
  const properties = useProperties(hid)
  const list = properties.data ?? []
  const equities = useEquities(
    hid,
    list.map((p) => p.id),
  )
  const [addingProperty, setAddingProperty] = useState(0)
  const loaded = equities.map((q) => q.data).filter((e): e is EquitySummary => !!e)
  const totals = portfolio(loaded)
  // Show the totals only when every property has its numbers.
  const ready = list.length > 0 && loaded.length === list.length
  const refresh = () => {
    void properties.refetch()
    equities.forEach((q) => void q.refetch())
  }

  const propertiesView = (
    <Section title="Properties" icon="home-outline" count={properties.data?.length} action={list.length > 0 ? <Button label="Add" icon="add" kind="secondary" onPress={() => setAddingProperty(Date.now())} testID="add-property" /> : undefined}>
      {properties.isPending ? (
        <Loading />
      ) : properties.isError ? (
        <ErrorState error={properties.error} onRetry={() => properties.refetch()} />
      ) : list.length === 0 ? (
        <Card>
          <EmptyState
            icon="home-outline"
            title="No properties yet"
            body="Add your property to track equity, mortgage payments and valuations."
            action={<Button label="Add a property" icon="add" onPress={() => setAddingProperty(Date.now())} testID="add-property" />}
          />
        </Card>
      ) : (
        list.map((p, i) => <PropertyCard key={p.id} property={p} equity={equities[i]?.data} onPress={() => router.push(`/finance/property/${p.id}` as Href, KEEP_MAIN)} />)
      )}
    </Section>
  )

  return (
    <Screen wide={layout !== 'compact'} refreshing={properties.isRefetching} onRefresh={refresh}>
      <MetricGrid>
        <Metric label="Net equity" value={ready ? money(totals.equity) : '–'} detail={list.length ? `${list.length} ${list.length === 1 ? 'property' : 'properties'}` : undefined} tone={tones.equity} testID="net-equity" />
        <Metric label="Property value" value={ready ? money(totals.value) : '–'} />
        <Metric label="Loans" value={ready ? money(totals.loans) : '–'} detail={ready && totals.lvr !== null ? `Loan to value ${percent(totals.lvr)}` : undefined} />
      </MetricGrid>
      {propertiesView}
      <PropertySheet key={addingProperty || 'closed'} hid={hid} open={addingProperty > 0} onClose={() => setAddingProperty(0)} onSaved={(id) => router.push(`/finance/property/${id}` as Href, KEEP_MAIN)} />
    </Screen>
  )
}
