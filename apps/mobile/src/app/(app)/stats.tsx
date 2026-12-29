import { useRouter, type Href } from 'expo-router'
import { View } from 'react-native'
import { useEquities, useExpenses, useProperties } from '@/api/finance'
import { useRecurringCosts } from '@/api/recurring'
import { useFuelAnalyticsOf, useVehicles } from '@/api/vehicles'
import { money, totalOf, windowStart } from '@/components/finance/calc'
import { CategoryTotals, MonthlyChart } from '@/components/finance/Expenses'
import { CostTotals } from '@/components/finance/Recurring'
import { inUse } from '@/components/finance/recurringLogic'
import { Section } from '@/components/finance/parts'
import { EquityPanel } from '@/components/finance/PropertyView'
import { FuelEconomy } from '@/components/vehicles/FuelEconomy'
import { Card, EmptyState, ErrorState, IconButton, Loading, Row, Screen, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/**
 * The charts of the house in one place: the mortgage, the recurring costs,
 * the fuel and the expenses. Each section shows only when it has data, and it opens the screen
 * where the records are.
 */
export default function StatsScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const properties = useProperties(hid)
  const vehicles = useVehicles('')
  const expenses = useExpenses(hid)
  const recurring = useRecurringCosts(hid)
  const regular = inUse(recurring.data ?? [])
  const homes = properties.data ?? []
  const cars = vehicles.data ?? []
  const equities = useEquities(hid, homes.map((p) => p.id))
  const fuel = useFuelAnalyticsOf(cars.map((v) => v.id))

  const queries = [properties, vehicles, expenses, recurring, ...equities, ...fuel]
  const refresh = () => queries.forEach((q) => void q.refetch())
  const failed = queries.find((q) => q.isError)

  const today = todayIso()
  const from = windowStart(today, 12)
  const spent = (expenses.data ?? []).filter((e) => e.date >= from && e.date <= today)

  const open = (label: string, href: string) => <IconButton icon="chevron-forward" label={`Open ${label}`} onPress={() => router.push(href as Href, KEEP_MAIN)} />

  const mortgage = homes.flatMap((p, i) => {
    const equity = equities[i]?.data
    return equity
      ? [
          <Section key={`home-${p.id}`} title={p.address} icon="home-outline" action={open(p.address, `/finance/property/${p.id}`)}>
            <EquityPanel hid={hid} property={p} equity={equity} />
          </Section>,
        ]
      : []
  })
  const running = regular.length
    ? [
        <Section key="recurring" title="Recurring costs" icon="repeat-outline" action={open('recurring costs', '/finance/recurring')}>
          <CostTotals costs={regular} />
        </Section>,
      ]
    : []
  const fuelled = cars
    .filter((_, i) => (fuel[i]?.data?.monthlyData.length ?? 0) > 0)
    .map((v) => (
      <Section key={`car-${v.id}`} title={`${v.name} fuel`} icon="car-outline" action={open(v.name, `/vehicles/${v.id}`)}>
        <FuelEconomy vehicleId={v.id} />
      </Section>
    ))
  running.push(...fuelled)
  if (spent.length > 0)
    running.push(
      <Section key="expenses" title="Household expenses" icon="receipt-outline" action={open('expenses', '/finance/expenses')}>
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="bodyStrong">Last 12 months</Text>
            <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
              {money(totalOf(spent))}
            </Text>
          </Row>
          <MonthlyChart rows={spent} lastMonth={today.slice(0, 7)} />
        </Card>
        <Card>
          <Text variant="bodyStrong">By category</Text>
          <CategoryTotals rows={spent} />
        </Card>
      </Section>,
    )

  const columns = [mortgage, running].filter((column) => column.length > 0)
  return (
    <Screen wide={layout === 'expanded'} refreshing={queries.some((q) => q.isRefetching)} onRefresh={refresh}>
      {failed?.error && <ErrorState error={failed.error} onRetry={refresh} />}
      {columns.length > 0 ? (
        <View style={layout === 'expanded' ? { flexDirection: 'row', alignItems: 'flex-start', gap: space.xl } : { gap: space.xl }}>
          {columns.map((column, i) => (
            <View key={i} style={[{ gap: space.xl }, layout === 'expanded' && { flex: 1 }]}>
              {column}
            </View>
          ))}
        </View>
      ) : queries.some((q) => q.isPending) ? (
        <Loading label="Loading stats" />
      ) : failed ? null : (
        <EmptyState icon="stats-chart-outline" title="Nothing to chart yet" body="Add a property, a few fill-ups or an expense, and the charts show here." />
      )}
    </Screen>
  )
}
