import { View } from 'react-native'
import type { HouseholdExpense } from '@/api/finance'
import { BarChart } from '@/components/charts'
import { Muted, ProgressBar, Row, Text } from '@/components/ui'
import { space } from '@/lib/theme'
import { longDate, money, monthLabel, shortDay, totalOf, totalsByCategory, totalsByMonth } from './calc'
import { Ledger } from './parts'

/** The expenses as a table on a large screen and as rows on a phone. */
export function ExpenseLedger({ rows, onPress, pageSize, totals = true }: { rows: HouseholdExpense[]; onPress: (e: HouseholdExpense) => void; pageSize?: number; totals?: boolean }) {
  return (
    <Ledger
      rows={rows}
      testID="expenses"
      pageSize={pageSize}
      columns={[
        { label: 'Date', value: (e) => shortDay(e.date), flex: 0.9 },
        { label: 'Category', value: (e) => e.category, flex: 1 },
        { label: 'Description', value: (e) => e.description, flex: 2, strong: true },
        { label: 'Vendor', value: (e) => e.vendorName ?? '–', flex: 1.1 },
        { label: 'Amount', value: (e) => money(e.amount, true), align: 'right', flex: 1, strong: true },
      ]}
      totals={totals ? ['Total', '', `${rows.length} ${rows.length === 1 ? 'expense' : 'expenses'}`, '', money(totalOf(rows), true)] : undefined}
      compact={(e) => ({ title: e.description, detail: [shortDay(e.date), e.category, e.vendorName].filter(Boolean).join(' · '), amount: money(e.amount, true) })}
      label={(e) => `${e.description}, ${money(e.amount, true)} on ${longDate(e.date)}`}
      onPress={onPress}
    />
  )
}

/** The total of each category, with a bar for its share. */
export function CategoryTotals({ rows, onPick }: { rows: HouseholdExpense[]; onPick?: (category: string) => void }) {
  const totals = totalsByCategory(rows)
  const all = totalOf(rows)
  if (totals.length === 0) return <Muted>No expenses for these dates.</Muted>
  return (
    <View style={{ gap: space.md }}>
      {totals.map((t) => (
        <View key={t.category} style={{ gap: space.xs }} accessibilityLabel={`${t.category}: ${money(t.total)}`}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="body" role={onPick ? 'button' : undefined} onPress={onPick ? () => onPick(t.category) : undefined}>
              {t.category}
            </Text>
            <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
              {money(t.total)}
            </Text>
          </Row>
          <ProgressBar value={all > 0 ? t.total / all : 0} />
        </View>
      ))}
    </View>
  )
}

/** A bar for each month. */
export function MonthlyChart({ rows, lastMonth, months = 12 }: { rows: HouseholdExpense[]; lastMonth: string; months?: number }) {
  const data = totalsByMonth(rows, lastMonth, months)
  const peak = data.reduce((a, b) => (b.total > a.total ? b : a), data[0])
  return (
    <BarChart
      data={data.map((m) => ({ label: monthLabel(m.month).slice(0, 3), value: m.total }))}
      accessibilityLabel={`Expenses each month for ${months} months. The largest month is ${monthLabel(peak.month)} with ${money(peak.total)}.`}
    />
  )
}
