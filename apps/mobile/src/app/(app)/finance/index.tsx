import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useEquities, useExpenses, useProperties, type EquitySummary, type HouseholdExpense, type Property } from '@/api/finance'
import { expenseCategories, money, percent, portfolio, totalOf, windowStart } from '@/components/finance/calc'
import { CategoryTotals, ExpenseLedger, MonthlyChart } from '@/components/finance/Expenses'
import { ExpenseSheet } from '@/components/finance/ExpenseSheet'
import { Metric, MetricGrid, Section } from '@/components/finance/parts'
import { PropertySheet } from '@/components/finance/PropertySheets'
import { useFinanceTones } from '@/components/finance/PropertyView'
import { Button, Card, EmptyState, ErrorState, Loading, Muted, ProgressBar, Row, Screen, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { space, useColors, useLayoutClass } from '@/lib/theme'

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

export default function FinanceScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const properties = useProperties(hid)
  const list = properties.data ?? []
  const equities = useEquities(
    hid,
    list.map((p) => p.id),
  )
  const expenses = useExpenses(hid)
  const [addingProperty, setAddingProperty] = useState(0)
  const [expenseSheet, setExpenseSheet] = useState<{ key: number; row?: HouseholdExpense } | null>(null)

  const today = todayIso()
  const from = windowStart(today, 12)
  const yearRows = (expenses.data ?? []).filter((e) => e.date >= from && e.date <= today)
  const loaded = equities.map((q) => q.data).filter((e): e is EquitySummary => !!e)
  const totals = portfolio(loaded)
  // Show the totals only when every property has its numbers.
  const ready = list.length > 0 && loaded.length === list.length
  const wide = layout === 'expanded'
  const tones = useFinanceTones()

  const refresh = () => {
    void properties.refetch()
    void expenses.refetch()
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
        list.map((p, i) => <PropertyCard key={p.id} property={p} equity={equities[i]?.data} onPress={() => router.push(`/finance/property/${p.id}` as Href)} />)
      )}
    </Section>
  )

  const expensesView = (
    <Section title="Expenses" icon="receipt-outline" count={expenses.data?.length} action={<Button label="Add" icon="add" kind="secondary" onPress={() => setExpenseSheet({ key: Date.now() })} testID="add-expense" />}>
      {expenses.isPending ? (
        <Loading />
      ) : expenses.isError ? (
        <ErrorState error={expenses.error} onRetry={() => expenses.refetch()} />
      ) : (expenses.data ?? []).length === 0 ? (
        <Card>
          <EmptyState icon="receipt-outline" title="No expenses yet" body="Add an expense to track the costs of the household." />
        </Card>
      ) : (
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
            <Text variant="bodyStrong">By category, last 12 months</Text>
            <CategoryTotals rows={yearRows} />
          </Card>
          <Text variant="bodyStrong">Recent</Text>
          <ExpenseLedger rows={(expenses.data ?? []).slice(0, 5)} pageSize={5} totals={false} onPress={(e) => setExpenseSheet({ key: e.id, row: e })} />
          <Button label="See all expenses" kind="ghost" icon="list-outline" onPress={() => router.push('/finance/expenses' as Href)} testID="all-expenses" />
        </>
      )}
    </Section>
  )

  return (
    <Screen wide={layout !== 'compact'} refreshing={properties.isRefetching || expenses.isRefetching} onRefresh={refresh}>
      <MetricGrid>
        <Metric label="Net equity" value={ready ? money(totals.equity) : '–'} detail={list.length ? `${list.length} ${list.length === 1 ? 'property' : 'properties'}` : undefined} tone={tones.equity} testID="net-equity" />
        <Metric label="Property value" value={ready ? money(totals.value) : '–'} />
        <Metric label="Loans" value={ready ? money(totals.loans) : '–'} detail={ready && totals.lvr !== null ? `Loan to value ${percent(totals.lvr)}` : undefined} />
        <Metric label="Expenses, 12 months" value={expenses.data ? money(totalOf(yearRows)) : '–'} detail={expenses.data ? `${yearRows.length} ${yearRows.length === 1 ? 'expense' : 'expenses'}` : undefined} />
      </MetricGrid>
      {wide ? (
        <Row gap={space.xl} style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: space.lg }}>{propertiesView}</View>
          <View style={{ flex: 1.2, gap: space.lg }}>{expensesView}</View>
        </Row>
      ) : (
        <>
          {propertiesView}
          {expensesView}
        </>
      )}
      <PropertySheet key={addingProperty || 'closed'} hid={hid} open={addingProperty > 0} onClose={() => setAddingProperty(0)} onSaved={(id) => router.push(`/finance/property/${id}` as Href)} />
      <ExpenseSheet key={expenseSheet?.key ?? 'closed'} hid={hid} open={!!expenseSheet} expense={expenseSheet?.row} categories={expenseCategories(expenses.data ?? [])} onClose={() => setExpenseSheet(null)} />
    </Screen>
  )
}
