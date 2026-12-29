import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { View } from 'react-native'
import { useEquities, useExpenses, useProperties, type EquitySummary } from '@/api/finance'
import { useRecurringCosts } from '@/api/recurring'
import { money, percent, portfolio, totalOf, windowStart } from '@/components/finance/calc'
import { CostsDueCard } from '@/components/finance/Recurring'
import { inUse, yearlyTotal } from '@/components/finance/recurringLogic'
import { Card, ErrorState, Muted, Row, Screen, Text, type IconName } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { space, useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

function AreaCard({ title, body, icon, value, detail, onPress, testID }: { title: string; body: string; icon: IconName; value: string; detail: string; onPress: () => void; testID: string }) {
  const c = useColors()
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <Row gap={space.md}>
        <Ionicons name={icon} size={22} color={c.accent} />
        <View style={{ flex: 1 }}>
          <Text variant="bodyStrong">{title}</Text>
          <Muted>{body}</Muted>
        </View>
        <Ionicons name="chevron-forward" size={18} color={c.muted} />
      </Row>
      <Row style={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
        <Text variant="heading" testID={testID} style={{ fontVariant: ['tabular-nums'] }}>
          {value}
        </Text>
        <Muted>{detail}</Muted>
      </Row>
    </Card>
  )
}

/** The start of Finance: a card for each part, with its main figure. */
export default function FinanceScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const recurring = useRecurringCosts(hid)
  const properties = useProperties(hid)
  const expenses = useExpenses(hid)
  const homes = properties.data ?? []
  const equities = useEquities(
    hid,
    homes.map((p) => p.id),
  )
  const loaded = equities.map((q) => q.data).filter((e): e is EquitySummary => !!e)
  const ready = homes.length > 0 && loaded.length === homes.length
  const totals = portfolio(loaded)

  const today = todayIso()
  const from = windowStart(today, 12)
  const spent = (expenses.data ?? []).filter((e) => e.date >= from && e.date <= today)
  const costs = inUse(recurring.data ?? [])

  const queries = [recurring, properties, expenses, ...equities]
  const failed = queries.find((q) => q.isError)
  const refresh = () => queries.forEach((q) => void q.refetch())
  const open = (href: string) => () => router.push(href as Href, KEEP_MAIN)

  return (
    <Screen wide={layout !== 'compact'} refreshing={queries.some((q) => q.isRefetching)} onRefresh={refresh}>
      {failed?.error && <ErrorState error={failed.error} onRetry={refresh} />}
      <CostsDueCard />
      <AreaCard
        title="Recurring costs"
        body="Insurance, bills, subscriptions and memberships"
        icon="repeat-outline"
        value={recurring.data ? `${money(yearlyTotal(costs) / 12)} a month` : '–'}
        detail={recurring.data ? `${money(yearlyTotal(costs))} a year` : ''}
        onPress={open('/finance/recurring')}
        testID="finance-recurring"
      />
      <AreaCard
        title="Property"
        body="Mortgages, home values and rent"
        icon="home-outline"
        value={ready ? `${money(totals.equity)} equity` : properties.data && homes.length === 0 ? 'No properties yet' : '–'}
        detail={ready && totals.lvr !== null ? `Loan to value ${percent(totals.lvr)}` : ''}
        onPress={open('/finance/property')}
        testID="finance-property"
      />
      <AreaCard
        title="Expenses"
        body="Costs that come once, such as a repair"
        icon="receipt-outline"
        value={expenses.data ? money(totalOf(spent)) : '–'}
        detail="Last 12 months"
        onPress={open('/finance/expenses')}
        testID="finance-expenses"
      />
    </Screen>
  )
}
