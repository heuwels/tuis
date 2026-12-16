import { Ionicons } from '@expo/vector-icons'
import { View } from 'react-native'
import { useFuelAnalytics } from '@/api/vehicles'
import { BarChart, LineChart } from '@/components/charts'
import { Card, ErrorState, Loading, Muted, Row, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { km, monthLabel, moneyWhole, perLitre, signedMoney } from './logic'
import { StatGrid, StatTile } from './parts'

function ChartCard({ title, detail, children }: { title: string; detail?: string; children: React.ReactNode }) {
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Text variant="bodyStrong">{title}</Text>
        {detail ? <Muted>{detail}</Muted> : null}
      </Row>
      {children}
    </Card>
  )
}

/** Fuel economy, price and spend by month (GET /api/vehicles/:id/fuel-analytics). */
export function FuelEconomy({ vehicleId }: { vehicleId: number }) {
  const c = useColors()
  const analytics = useFuelAnalytics(vehicleId)

  if (analytics.isPending) return <Loading />
  if (analytics.isError) return <ErrorState error={analytics.error} onRetry={() => analytics.refetch()} />
  const { monthlyData, keyMetrics, spendBreakdown } = analytics.data
  if (monthlyData.length === 0) return <Muted>Add two or more fill-ups to see the fuel economy.</Muted>

  // The charts show the last 12 months.
  const months = monthlyData.slice(-12)
  const labels = months.map((m) => monthLabel(m.month))
  const economyMonths = months.filter((m) => m.fuelEconomy)
  const latestEconomy = economyMonths[economyMonths.length - 1]?.fuelEconomy ?? null
  const deltaColor = (v: number) => (v > 0 ? c.late : c.done)

  return (
    <View style={{ gap: space.md }}>
      {keyMetrics && (
        <StatGrid>
          {latestEconomy !== null && <StatTile label="Latest economy" value={`${latestEconomy.toFixed(1)} L/100 km`} />}
          {keyMetrics.rolling3MonthPrice !== null && Number.isFinite(keyMetrics.rolling3MonthPrice) && (
            <StatTile label="Price, last 3 months" value={perLitre(keyMetrics.rolling3MonthPrice)} detail={keyMetrics.allTimePrice ? `All time ${perLitre(keyMetrics.allTimePrice)}` : undefined} />
          )}
          {keyMetrics.recentCostPerKm !== null && (
            <StatTile label="Fuel cost per km, last 3 months" value={`$${keyMetrics.recentCostPerKm.toFixed(2)}/km`} detail={keyMetrics.priorCostPerKm ? `3 months before $${keyMetrics.priorCostPerKm.toFixed(2)}/km` : undefined} />
          )}
          {keyMetrics.avgMonthlyDistance !== null && <StatTile label="Distance per month" value={km(Math.round(keyMetrics.avgMonthlyDistance))} />}
        </StatGrid>
      )}

      {spendBreakdown && (
        <Card>
          <Text variant="bodyStrong">This month and last month</Text>
          <Row style={{ flexWrap: 'wrap' }}>
            <Muted>{monthLabel(spendBreakdown.previousMonth)}</Muted>
            <Text variant="bodyStrong">{moneyWhole(spendBreakdown.previousSpend)}</Text>
            <Ionicons name="arrow-forward" size={14} color={c.muted} />
            <Muted>{monthLabel(spendBreakdown.currentMonth)}</Muted>
            <Text variant="bodyStrong">{moneyWhole(spendBreakdown.currentSpend)}</Text>
            {spendBreakdown.spendDelta !== 0 && (
              <Row gap={2}>
                <Ionicons name={spendBreakdown.spendDelta > 0 ? 'trending-up' : 'trending-down'} size={14} color={deltaColor(spendBreakdown.spendDelta)} />
                <Text variant="small" color={deltaColor(spendBreakdown.spendDelta)}>
                  {signedMoney(spendBreakdown.spendDelta)}
                </Text>
              </Row>
            )}
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Muted>Change from the fuel price</Muted>
            <Text variant="small" color={deltaColor(spendBreakdown.priceEffect)}>
              {signedMoney(spendBreakdown.priceEffect)}
            </Text>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Muted>Change from the litres bought</Muted>
            <Text variant="small" color={deltaColor(spendBreakdown.volumeEffect)}>
              {signedMoney(spendBreakdown.volumeEffect)}
            </Text>
          </Row>
        </Card>
      )}

      <ChartCard title="Fuel economy" detail="L/100 km">
        <LineChart labels={labels} series={[{ name: 'Economy', color: c.accent, values: months.map((m) => m.fuelEconomy) }]} accessibilityLabel="Fuel economy by month, in litres per 100 km" />
      </ChartCard>
      <ChartCard title="Spend per month" detail="$">
        <BarChart data={months.map((m, i) => ({ label: labels[i], value: m.totalSpend }))} color={c.accent} accessibilityLabel="Fuel spend by month, in dollars" />
      </ChartCard>
      <ChartCard title="Average price" detail="$/L">
        <LineChart labels={labels} series={[{ name: 'Price', color: c.late, values: months.map((m) => m.avgPricePerLitre) }]} accessibilityLabel="Average fuel price by month, in dollars per litre" />
      </ChartCard>
      <ChartCard title="Distance per month" detail="km">
        <BarChart data={months.map((m, i) => ({ label: labels[i], value: m.distanceKm ?? 0 }))} color={c.today} accessibilityLabel="Distance by month, in km" />
      </ChartCard>
    </View>
  )
}
