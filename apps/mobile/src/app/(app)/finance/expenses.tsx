import { useState } from 'react'
import { View } from 'react-native'
import { useExpenses, type HouseholdExpense } from '@/api/finance'
import { expenseCategories, filterExpenses, isIsoDate, money, totalOf, windowStart } from '@/components/finance/calc'
import { CategoryTotals, ExpenseLedger, MonthlyChart } from '@/components/finance/Expenses'
import { ExpenseSheet } from '@/components/finance/ExpenseSheet'
import { Button, Card, Chip, ChipRow, EmptyState, ErrorState, Field, Loading, Muted, Row, Screen, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { space, useLayoutClass } from '@/lib/theme'

type Period = 'all' | 'month' | 'quarter' | 'year' | 'twelve'
const PERIODS: { key: Period; label: string }[] = [
  { key: 'all', label: 'All time' },
  { key: 'month', label: 'This month' },
  { key: 'quarter', label: '3 months' },
  { key: 'year', label: 'This year' },
  { key: 'twelve', label: '12 months' },
]

function periodRange(period: Period, today: string): { from: string; to: string } {
  switch (period) {
    case 'month':
      return { from: windowStart(today, 1), to: today }
    case 'quarter':
      return { from: windowStart(today, 3), to: today }
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today }
    case 'twelve':
      return { from: windowStart(today, 12), to: today }
    default:
      return { from: '', to: '' }
  }
}

export default function ExpensesScreen() {
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const expenses = useExpenses(hid)
  const [category, setCategory] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sheet, setSheet] = useState<{ key: number; row?: HouseholdExpense } | null>(null)

  const today = todayIso()
  const all = expenses.data ?? []
  const categories = expenseCategories(all)
  const fromError = from && !isIsoDate(from) ? 'Type a date as YYYY-MM-DD.' : null
  const toError = to && !isIsoDate(to) ? 'Type a date as YYYY-MM-DD.' : null
  // A date that is not complete does not filter the list.
  const rows = filterExpenses(all, { category, from: fromError ? '' : from, to: toError ? '' : to })
  const filtered = !!category || !!from || !!to
  const activePeriod = PERIODS.find((p) => {
    const r = periodRange(p.key, today)
    return r.from === from && r.to === to
  })?.key
  const wide = layout === 'expanded'

  const filters = (
    <View style={{ gap: space.md }}>
      <Button label="Add expense" icon="add" onPress={() => setSheet({ key: Date.now() })} testID="add-expense" style={{ alignSelf: 'flex-start' }} />
      <ChipRow>
        <Chip label="All" selected={category === null} onPress={() => setCategory(null)} />
        {categories.map((cat) => (
          <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} />
        ))}
      </ChipRow>
      <ChipRow>
        {PERIODS.map((p) => (
          <Chip
            key={p.key}
            label={p.label}
            icon="calendar-outline"
            selected={activePeriod === p.key}
            onPress={() => {
              const r = periodRange(p.key, today)
              setFrom(r.from)
              setTo(r.to)
            }}
          />
        ))}
      </ChipRow>
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="From" value={from} onChangeText={setFrom} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} error={fromError} testID="expenses-from" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="To" value={to} onChangeText={setTo} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} error={toError} testID="expenses-to" />
        </View>
      </Row>
    </View>
  )

  const summaryLine = (
    <Row style={{ justifyContent: 'space-between' }}>
      <Muted>{`${rows.length} ${rows.length === 1 ? 'expense' : 'expenses'}`}</Muted>
      <Text variant="bodyStrong" testID="expenses-total" style={{ fontVariant: ['tabular-nums'] }}>
        {`Total ${money(totalOf(rows), true)}`}
      </Text>
    </Row>
  )

  const yearRows = all.filter((e) => e.date >= windowStart(today, 12) && e.date <= today)
  const charts = all.length > 0 && (
    <>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="bodyStrong">Last 12 months</Text>
          <Text variant="bodyStrong" style={{ fontVariant: ['tabular-nums'] }}>
            {money(totalOf(yearRows))}
          </Text>
        </Row>
        <MonthlyChart rows={yearRows} lastMonth={today.slice(0, 7)} />
      </Card>
      <Card>
        <Text variant="bodyStrong">By category</Text>
        {wide && summaryLine}
        <CategoryTotals rows={rows} onPick={setCategory} />
      </Card>
    </>
  )

  const listView = expenses.isPending ? (
    <Loading />
  ) : expenses.isError ? (
    <ErrorState error={expenses.error} onRetry={() => expenses.refetch()} />
  ) : rows.length === 0 ? (
    <EmptyState
      icon="receipt-outline"
      title={filtered ? 'No expenses match' : 'No expenses yet'}
      body={filtered ? 'Change the filters to see more.' : 'Add your first expense to track the costs of the household.'}
      action={
        filtered ? (
          <Button
            label="Clear the filters"
            kind="ghost"
            onPress={() => {
              setCategory(null)
              setFrom('')
              setTo('')
            }}
          />
        ) : (
          <Button label="Add an expense" icon="add" onPress={() => setSheet({ key: Date.now() })} />
        )
      }
    />
  ) : (
    <>
      {!wide && summaryLine}
      <ExpenseLedger rows={rows} pageSize={30} totals onPress={(e) => setSheet({ key: e.id, row: e })} />
    </>
  )

  return (
    <Screen wide={layout !== 'compact'} refreshing={expenses.isRefetching} onRefresh={() => expenses.refetch()}>
      {wide ? (
        <Row gap={space.xl} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 2.2, gap: space.lg }}>
            {filters}
            {listView}
          </View>
          <View style={{ flex: 1, gap: space.lg }}>{charts}</View>
        </Row>
      ) : (
        <>
          {filters}
          {listView}
          {charts}
        </>
      )}
      <ExpenseSheet key={sheet?.key ?? 'closed'} hid={hid} open={!!sheet} expense={sheet?.row} categories={categories} onClose={() => setSheet(null)} />
    </Screen>
  )
}
