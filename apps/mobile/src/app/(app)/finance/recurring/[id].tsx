import { Ionicons } from '@expo/vector-icons'
import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { useEndCost, useRecurringCosts, useRemoveCost, useRemovePrice } from '@/api/recurring'
import { LineChart } from '@/components/charts'
import { confirm } from '@/components/chores/ChoreSheets'
import { longDate, money, monthLabel, thousands } from '@/components/finance/calc'
import { Metric, MetricGrid, Section } from '@/components/finance/parts'
import { useCostOwner } from '@/components/finance/Recurring'
import { changeText, dueText, KIND_LABELS, loyaltyTip, OUTCOME_LABELS, periodLabel } from '@/components/finance/recurringLogic'
import { CostSheet, mainMode, PriceSheet, type PriceMode } from '@/components/finance/RecurringSheets'
import { Button, Card, Divider, EmptyState, ErrorState, IconButton, Loading, Muted, Row, Screen, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { sortPrices } from '@/lib/recurring'
import { space, useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

export default function RecurringCostScreen() {
  const c = useColors()
  const router = useRouter()
  const layout = useLayoutClass()
  const id = Number(useLocalSearchParams<{ id: string }>().id)
  const hid = useHouseholdId()
  const costs = useRecurringCosts(hid)
  const ownerOf = useCostOwner()
  const end = useEndCost(hid)
  const remove = useRemoveCost(hid)
  const removePrice = useRemovePrice(hid, id)
  const [editing, setEditing] = useState(0)
  const [price, setPrice] = useState<{ key: number; mode: PriceMode } | null>(null)

  if (costs.isPending) return <Screen><Loading /></Screen>
  if (costs.isError) return <Screen><ErrorState error={costs.error} onRetry={() => costs.refetch()} /></Screen>
  const cost = costs.data.find((x) => x.id === id)
  if (!cost) return <Screen><EmptyState icon="repeat-outline" title="This cost isn't here any more" /></Screen>

  const today = todayIso()
  const mode = mainMode(cost)
  const tip = loyaltyTip(cost, today)
  const change = changeText(cost)
  const prices = sortPrices(cost.prices)
  const error = end.error ?? remove.error ?? removePrice.error
  const record = mode === 'change' ? 'Change the price' : cost.isEstimate || cost.kind === 'bill' ? 'Record a payment' : 'Record a renewal'

  return (
    <Screen wide={layout !== 'compact'} refreshing={costs.isRefetching} onRefresh={() => costs.refetch()}>
      <View style={{ gap: space.xs }}>
        <Text variant="title" role="heading" aria-level={1}>
          {cost.name}
        </Text>
        <Muted>{[KIND_LABELS[cost.kind], cost.provider, ownerOf(cost)].filter(Boolean).join(' · ')}</Muted>
      </View>
      <Row style={{ flexWrap: 'wrap' }}>
        {!cost.endedOn && <Button label={record} icon={mode === 'change' ? 'pricetag-outline' : 'checkmark'} onPress={() => setPrice({ key: Date.now(), mode })} testID="record-price" />}
        <Button label="Edit" icon="create-outline" kind="secondary" onPress={() => setEditing(Date.now())} testID="edit-cost" />
        {cost.url && <Button label="Website" icon="open-outline" kind="secondary" onPress={() => Linking.openURL(cost.url!)} />}
      </Row>
      {error && <ErrorState error={error} />}
      <MetricGrid>
        <Metric label="Price" value={cost.amount === null ? '–' : money(cost.amount, true)} detail={cost.isEstimate ? `${periodLabel(cost)}, average of the last 12 months` : periodLabel(cost)} />
        <Metric label="Each year" value={money(cost.yearly)} tone={c.accent} testID="cost-yearly" />
        <Metric label="Each month" value={money(cost.monthly, true)} />
        <Metric label={cost.endedOn ? 'Status' : 'Next due'} value={cost.endedOn ? 'Stopped' : longDate(cost.dueOn)} detail={dueText(cost, today)} tone={!cost.endedOn && (cost.dueOn < today || cost.needsPrice) ? c.late : undefined} testID="cost-next" />
      </MetricGrid>
      {tip && (
        <Card>
          <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
            <Ionicons name="trending-up-outline" size={20} color={c.late} />
            <Text style={{ flex: 1 }} testID="loyalty-tip">
              {tip}
            </Text>
          </Row>
        </Card>
      )}
      {cost.vehicleId && (cost.isRego || cost.kind === 'insurance') ? (
        <Button label={`Open ${ownerOf(cost) ?? 'the vehicle'}`} kind="ghost" icon="car-outline" onPress={() => router.push(`/vehicles/${cost.vehicleId}` as Href, KEEP_MAIN)} style={{ alignSelf: 'flex-start' }} />
      ) : null}
      {cost.notes ? (
        <Card>
          <Muted>Notes</Muted>
          <Text selectable>{cost.notes}</Text>
        </Card>
      ) : null}
      <Section title="Price history" icon="time-outline" count={prices.length} action={<Button label="Add an earlier price" kind="ghost" icon="add" onPress={() => setPrice({ key: Date.now(), mode: 'old' })} testID="add-old-price" />}>
        {prices.length >= 2 && (
          <Card>
            {change && <Muted>{`${change} since the time before`}</Muted>}
            <LineChart
              labels={prices.map((p) => monthLabel(p.date.slice(0, 7)))}
              series={[{ name: 'Price', color: c.accent, values: prices.map((p) => p.amount) }]}
              format={(n) => (n >= 1000 ? thousands(n) : money(n))}
              height={180}
              accessibilityLabel={`Price from ${money(prices[0].amount, true)} on ${longDate(prices[0].date)} to ${money(prices[prices.length - 1].amount, true)} on ${longDate(prices[prices.length - 1].date)}.`}
            />
          </Card>
        )}
        <Card>
          {cost.prices.map((p, i) => (
            <View key={p.id} style={{ gap: space.sm }}>
              {i > 0 && <Divider />}
              <Row>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
                    {money(p.amount, true)}
                  </Text>
                  <Muted>{[longDate(p.date), p.provider, p.outcome && OUTCOME_LABELS[p.outcome]].filter(Boolean).join(' · ')}</Muted>
                  {p.notes ? <Muted>{p.notes}</Muted> : null}
                </View>
                <IconButton
                  icon="close"
                  size={18}
                  color={c.muted}
                  label={`Delete the price from ${longDate(p.date)}`}
                  onPress={async () => {
                    if (await confirm(`Delete the price from ${longDate(p.date)}?`, 'The next due date stays the same.', 'Delete')) removePrice.mutate(p.id)
                  }}
                />
              </Row>
            </View>
          ))}
          {prices.length === 0 && <Muted>No prices yet.</Muted>}
        </Card>
      </Section>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          label={cost.endedOn ? 'Start it again' : 'I cancelled this'}
          kind="ghost"
          icon={cost.endedOn ? 'refresh' : 'close-circle-outline'}
          busy={end.isPending}
          onPress={() => end.mutate({ id, endedOn: cost.endedOn ? null : today })}
          testID="end-cost"
        />
        <Button
          label="Delete"
          kind="ghost"
          icon="trash-outline"
          busy={remove.isPending}
          onPress={async () => {
            if (await confirm(`Delete "${cost.name}"?`, 'This also deletes its price history. If you cancelled it, choose "I cancelled this" to keep the history.', 'Delete')) remove.mutate(id, { onSuccess: () => router.replace('/finance/recurring' as Href, KEEP_MAIN) })
          }}
        />
      </Row>
      <CostSheet key={`edit-${editing}`} hid={hid} open={editing > 0} cost={cost} onClose={() => setEditing(0)} />
      <PriceSheet key={price?.key ?? 'closed'} hid={hid} cost={cost} mode={price?.mode ?? null} onClose={() => setPrice(null)} />
    </Screen>
  )
}
