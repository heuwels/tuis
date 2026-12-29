import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { Pressable, View } from 'react-native'
import { useRecurringCosts, type RecurringCost } from '@/api/recurring'
import { useVehicles } from '@/api/vehicles'
import { RowDivider } from '@/components/chores/ChoreRow'
import { Card, Muted, ProgressBar, Row, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId, useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { useProperties } from '@/api/finance'
import { money } from './calc'
import { changeText, dueText, KIND_ICONS, KIND_LABELS, needAttention, periodLabel, totalsByKind, yearlyTotal } from './recurringLogic'
import { KEEP_MAIN } from '@/lib/nav'

export const costHref = (id: number) => `/finance/recurring/${id}` as Href

/** Who or what a cost is for, as a name. Null is the whole household. */
export function useCostOwner() {
  const { users } = useIdentity()
  const vehicles = useVehicles('')
  const properties = useProperties(useHouseholdId())
  return (c: RecurringCost): string | null =>
    (c.userId && users.find((u) => u.id === c.userId)?.name) || (c.vehicleId && vehicles.data?.find((v) => v.id === c.vehicleId)?.name) || (c.propertyId && properties.data?.find((p) => p.id === c.propertyId)?.address) || null
}

export function CostRow({ cost, owner }: { cost: RecurringCost; owner?: string | null }) {
  const c = useColors()
  const router = useRouter()
  const today = todayIso()
  const urgent = !cost.endedOn && (cost.dueOn < today || cost.needsPrice)
  const change = changeText(cost)
  const about = [owner, cost.provider !== cost.name && cost.provider].filter(Boolean).join(' · ')
  return (
    <Pressable
      onPress={() => router.push(costHref(cost.id), KEEP_MAIN)}
      accessibilityRole="button"
      accessibilityLabel={cost.name}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, backgroundColor: pressed ? c.surface2 : undefined })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {cost.name}
        </Text>
        {about ? <Muted numberOfLines={1}>{about}</Muted> : null}
        <Text variant="small" color={urgent ? c.late : c.muted}>
          {dueText(cost, today)}
        </Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}>
        <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
          {cost.amount === null ? '–' : `${cost.isEstimate ? 'About ' : ''}${money(cost.amount, !Number.isInteger(cost.amount) && !cost.isEstimate)}`}
        </Text>
        <Muted>{periodLabel(cost)}</Muted>
        {change && !cost.endedOn && (
          <Text variant="small" color={cost.change!.amount > 0 ? c.late : c.done}>
            {change}
          </Text>
        )}
      </View>
    </Pressable>
  )
}

/** A card with a row for each cost. */
export function CostList({ costs }: { costs: RecurringCost[] }) {
  const owner = useCostOwner()
  return (
    <Card style={{ gap: 0, paddingVertical: space.xs }}>
      {costs.map((cost, i) => (
        <View key={cost.id}>
          {i > 0 && <RowDivider />}
          <CostRow cost={cost} owner={owner(cost)} />
        </View>
      ))}
    </Card>
  )
}

/** The true cost: what to put aside each month, by kind. */
export function CostTotals({ costs }: { costs: RecurringCost[] }) {
  const c = useColors()
  const yearly = yearlyTotal(costs)
  const kinds = totalsByKind(costs).filter((k) => k.count > 0)
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Muted>To put aside each month</Muted>
          <Text variant="title" color={c.accent} testID="recurring-monthly" style={{ fontVariant: ['tabular-nums'] }}>
            {money(yearly / 12)}
          </Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Muted>Each year</Muted>
          <Text variant="heading" testID="recurring-yearly" style={{ fontVariant: ['tabular-nums'] }}>
            {money(yearly)}
          </Text>
        </View>
      </Row>
      {kinds.map((k) => (
        <View key={k.kind} style={{ gap: space.xs }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row>
              <Ionicons name={KIND_ICONS[k.kind]} size={16} color={c.muted} />
              <Text>{KIND_LABELS[k.kind]}</Text>
            </Row>
            <Muted>{`${money(k.yearly / 12)} a month · ${money(k.yearly)} a year`}</Muted>
          </Row>
          <ProgressBar value={yearly ? k.yearly / yearly : 0} />
        </View>
      ))}
    </Card>
  )
}

/** For Home: the costs that need a person now. It shows nothing when there are none. */
export function CostsDueCard() {
  const c = useColors()
  const router = useRouter()
  const costs = useRecurringCosts(useHouseholdId())
  const today = todayIso()
  const due = needAttention(costs.data ?? [], today)
  if (due.length === 0) return null
  return (
    <Card>
      <Row>
        <Ionicons name="calendar-outline" size={18} color={c.accent} />
        <Text variant="bodyStrong">Coming up to pay or renew</Text>
      </Row>
      {due.slice(0, 5).map((cost) => (
        <Pressable key={cost.id} accessibilityRole="button" accessibilityLabel={cost.name} onPress={() => router.push(costHref(cost.id), KEEP_MAIN)}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text>{cost.name}</Text>
              <Text variant="small" color={cost.dueOn < today || cost.needsPrice ? c.late : c.muted}>
                {dueText(cost, today)}
              </Text>
            </View>
            {cost.amount !== null && <Text style={{ fontVariant: ['tabular-nums'] }}>{money(cost.amount)}</Text>}
          </Row>
        </Pressable>
      ))}
      {due.length > 5 && <Muted>{`${due.length - 5} more`}</Muted>}
    </Card>
  )
}
