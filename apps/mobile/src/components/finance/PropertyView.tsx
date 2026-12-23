import { useState } from 'react'
import { View } from 'react-native'
import { useEquity, useIncome, usePayments, useProperty, useRates, useValuations, type EquitySummary, type MortgagePayment, type Property, type PropertyIncome, type PropertyValuation } from '@/api/finance'
import { BarChart, ChartKey, LineChart, StackedBarChart } from '@/components/charts'
import { Button, Card, Divider, ErrorState, Loading, Muted, Row, Text } from '@/components/ui'
import { space, useColors, useLayoutClass } from '@/lib/theme'
import { equityShares, longDate, lvrHistory, money, monthLabel, paymentHistory, paymentTotals, percent, shortDay, signedMoney, thousands, totalOf, valueHistory } from './calc'
import { Dot, Ledger, Metric, MetricGrid, Section, SplitBar } from './parts'
import { incomeCategoryLabel, IncomeSheet, PaymentSheet, PropertySheet, RateSheet, ValuationSheet } from './PropertySheets'

// The screen of one property: the equity summary, the chart, and the payments,
// rates, valuations and income.

export function useFinanceTones() {
  const c = useColors()
  return { value: c.today, loan: c.late, equity: c.accent, income: c.done, interest: c.late, principal: c.accent }
}

function SummaryLine({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Muted variant="body">{label}</Muted>
      <Text variant="bodyStrong" color={tone} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
    </Row>
  )
}

/**
 * The mortgage charts: the home value, the loan to value ratio, and each
 * payment split into interest and principal. A tap on a chart shows the
 * figures for that point.
 */
function MortgageCharts({ hid, property, equity }: { hid: number; property: Property; equity: EquitySummary }) {
  const c = useColors()
  const payments = usePayments(hid, property.id)
  const valuations = useValuations(hid, property.id)
  const values = valuations.data ? valueHistory(property, valuations.data) : []
  const lvr = lvrHistory(equity.monthlyTimeline).filter((t) => t.lvr !== null)
  const paid = payments.data ? paymentHistory(payments.data) : []
  const monthOf = (date: string) => monthLabel(date.slice(0, 7))
  return (
    <>
      {values.length >= 2 && (
        <Card>
          <Text variant="bodyStrong">Home value</Text>
          <LineChart
            labels={values.map((v) => monthOf(v.date))}
            series={[{ name: 'Value', color: c.today, values: values.map((v) => v.value) }]}
            format={thousands}
            height={200}
            detail={(i) => `${longDate(values[i].date)}: ${money(values[i].value)}`}
            accessibilityLabel={`Home value from ${money(values[0].value)} in ${monthOf(values[0].date)} to ${money(values[values.length - 1].value)} in ${monthOf(values[values.length - 1].date)}.`}
          />
        </Card>
      )}
      {lvr.length >= 2 && (
        <Card>
          <Text variant="bodyStrong">Loan to value</Text>
          <LineChart
            labels={lvr.map((t) => monthLabel(t.month))}
            series={[{ name: 'Loan to value', color: c.accent, values: lvr.map((t) => t.lvr) }]}
            format={(n) => percent(n, 0)}
            height={180}
            detail={(i) => `${monthLabel(lvr[i].month)}: ${percent(lvr[i].lvr)}`}
            accessibilityLabel={`Loan to value from ${percent(lvr[0].lvr)} in ${monthLabel(lvr[0].month)} to ${percent(lvr[lvr.length - 1].lvr)} in ${monthLabel(lvr[lvr.length - 1].month)}.`}
          />
        </Card>
      )}
      {paid.length >= 2 && (
        <Card>
          <Text variant="bodyStrong">Payments</Text>
          <StackedBarChart
            labels={paid.map((p) => monthOf(p.date))}
            series={[
              { name: 'Interest', color: c.chartInterest, values: paid.map((p) => p.interest) },
              { name: 'Principal', color: c.chartPrincipal, values: paid.map((p) => p.principal) },
            ]}
            format={thousands}
            height={200}
            detail={(i) => `${longDate(paid[i].date)}: paid ${money(paid[i].total, true)}, interest ${money(paid[i].interest, true)}, principal ${money(paid[i].principal, true)}`}
            accessibilityLabel={`Payments from ${monthOf(paid[0].date)} to ${monthOf(paid[paid.length - 1].date)}, split into interest and principal.`}
          />
          <ChartKey
            items={[
              { name: 'Interest', color: c.chartInterest },
              { name: 'Principal', color: c.chartPrincipal },
            ]}
          />
        </Card>
      )}
    </>
  )
}

/** The figures and the charts of a property. The property screen and Stats show it. */
export function EquityPanel({ hid, property, equity }: { hid: number; property: Property; equity: EquitySummary }) {
  const c = useColors()
  const tones = useFinanceTones()
  const shares = equityShares(equity)
  const timeline = equity.monthlyTimeline
  const hasIncome = timeline.some((t) => t.income > 0)
  const s = equity.paymentSummary
  return (
    <View style={{ gap: space.lg }}>
      <MetricGrid>
        <Metric label="Current value" value={money(equity.currentValue)} tone={tones.value} testID="metric-value" />
        <Metric label="Loan balance" value={money(equity.loanBalance)} detail={equity.currentRate !== null ? `Rate ${percent(equity.currentRate, 2)}` : undefined} tone={tones.loan} />
        <Metric label="Equity" value={money(equity.totalEquity)} tone={tones.equity} testID="metric-equity" />
        <Metric label="Loan to value" value={percent(equity.lvr)} />
        {equity.totalIncome > 0 && <Metric label="Net cash flow" value={signedMoney(equity.netCashflow)} detail="Income less repayments" tone={equity.netCashflow >= 0 ? c.done : c.late} />}
        {equity.totalIncome > 0 && <Metric label="Gross yield" value={percent(equity.grossYield)} detail="Yearly income over value" />}
      </MetricGrid>

      {shares.total > 0 && (
        <Card>
          <Text variant="bodyStrong">Where the equity comes from</Text>
          <SplitBar share={shares.principal} left={tones.principal} right={tones.value} label={`From payments ${money(equity.equityFromPrincipal)}, from a rise in value ${money(equity.equityFromAppreciation)}`} />
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Row gap={6}>
              <Dot color={tones.principal} />
              <Muted>{`From payments ${money(equity.equityFromPrincipal)}`}</Muted>
            </Row>
            <Row gap={6}>
              <Dot color={tones.value} />
              <Muted>{`From a rise in value ${money(equity.equityFromAppreciation)}`}</Muted>
            </Row>
          </Row>
        </Card>
      )}

      {timeline.length >= 2 && (
        <Card>
          <Text variant="bodyStrong">Equity over time</Text>
          <LineChart
            labels={timeline.map((t) => monthLabel(t.month))}
            series={[
              { name: 'Value', color: tones.value, values: timeline.map((t) => t.estimatedValue) },
              { name: 'Loan', color: tones.loan, values: timeline.map((t) => t.loanBalance) },
              { name: 'Equity', color: tones.equity, values: timeline.map((t) => t.equity) },
            ]}
            minZero
            height={220}
            accessibilityLabel={`Equity over time. Equity grew from ${money(timeline[0].equity)} in ${monthLabel(timeline[0].month)} to ${money(timeline[timeline.length - 1].equity)}.`}
          />
          <ChartKey
            items={[
              { name: 'Value', color: tones.value },
              { name: 'Loan', color: tones.loan },
              { name: 'Equity', color: tones.equity },
            ]}
          />
        </Card>
      )}

      <MortgageCharts hid={hid} property={property} equity={equity} />

      {hasIncome && timeline.length >= 2 && (
        <Card>
          <Text variant="bodyStrong">Income each month</Text>
          <BarChart data={timeline.map((t) => ({ label: monthLabel(t.month), value: t.income }))} color={tones.income} accessibilityLabel={`Income each month. Total ${money(equity.totalIncome)}.`} />
        </Card>
      )}

      {s.totalPaid > 0 && (
        <Card>
          <Text variant="bodyStrong">Repayments</Text>
          <SummaryLine label="Total paid" value={money(s.totalPaid)} />
          <SummaryLine label="Interest" value={money(s.totalInterest)} tone={tones.interest} />
          <SummaryLine label="Principal" value={money(s.totalPrincipal)} tone={tones.principal} />
          <Divider />
          <SummaryLine label="Average each month" value={money(s.avgMonthlyPayment)} />
        </Card>
      )}
    </View>
  )
}

function PaymentsSection({ hid, property }: { hid: number; property: Property }) {
  const tones = useFinanceTones()
  const payments = usePayments(hid, property.id)
  const [editing, setEditing] = useState<{ key: number; row?: MortgagePayment } | null>(null)
  const rows = payments.data ?? []
  const totals = paymentTotals(rows)
  return (
    <Section title="Mortgage payments" icon="card-outline" count={payments.data?.length} action={<Button label="Add" icon="add" kind="secondary" onPress={() => setEditing({ key: Date.now() })} testID="add-payment" />}>
      {payments.isPending ? (
        <Loading />
      ) : payments.isError ? (
        <ErrorState error={payments.error} onRetry={() => payments.refetch()} />
      ) : rows.length === 0 ? (
        <Muted>No payments yet. Add a payment to track the loan.</Muted>
      ) : (
        <Ledger
          rows={rows}
          testID="payments"
          columns={[
            { label: 'Date', value: (p) => shortDay(p.date), flex: 1 },
            { label: 'Payment', value: (p) => money(p.paymentAmount, true), align: 'right', flex: 1.2, strong: true },
            { label: 'Interest', value: (p) => money(p.interestAmount, true), align: 'right', flex: 1.2, tone: tones.interest },
            { label: 'Principal', value: (p) => money(p.principalAmount, true), align: 'right', flex: 1.2, tone: tones.principal },
          ]}
          totals={['Totals', money(totals.payment, true), money(totals.interest, true), money(totals.principal, true)]}
          compact={(p) => ({ title: longDate(p.date), detail: `Interest ${money(p.interestAmount, true)} · Principal ${money(p.principalAmount, true)}`, amount: money(p.paymentAmount, true) })}
          label={(p) => `Payment of ${money(p.paymentAmount, true)} on ${longDate(p.date)}`}
          onPress={(p) => setEditing({ key: p.id, row: p })}
        />
      )}
      <PaymentSheet key={editing?.key ?? 'closed'} hid={hid} propertyId={property.id} open={!!editing} payment={editing?.row} onClose={() => setEditing(null)} />
    </Section>
  )
}

function RatesSection({ hid, property }: { hid: number; property: Property }) {
  const rates = useRates(hid, property.id)
  const [adding, setAdding] = useState(0)
  const rows = rates.data ?? []
  return (
    <Section title="Interest rates" icon="trending-down-outline" count={rates.data?.length} action={<Button label="Add" icon="add" kind="secondary" onPress={() => setAdding(Date.now())} testID="add-rate" />}>
      {rates.isPending ? (
        <Loading />
      ) : rates.isError ? (
        <ErrorState error={rates.error} onRetry={() => rates.refetch()} />
      ) : rows.length === 0 ? (
        <Muted>No rates yet. Add the rate of the loan.</Muted>
      ) : (
        <Ledger
          rows={rows}
          testID="rates"
          columns={[
            { label: 'Rate', value: (r) => percent(r.annualRate, 2), strong: true, flex: 0.8 },
            { label: 'From', value: (r) => longDate(r.effectiveDate), flex: 1 },
            { label: 'Notes', value: (r) => r.notes ?? '–', flex: 2 },
          ]}
          compact={(r) => ({ title: percent(r.annualRate, 2), detail: [`From ${longDate(r.effectiveDate)}`, r.notes].filter(Boolean).join(' · '), amount: '' })}
          label={(r) => `${percent(r.annualRate, 2)} from ${longDate(r.effectiveDate)}`}
        />
      )}
      <RateSheet key={adding || 'closed'} hid={hid} propertyId={property.id} open={adding > 0} onClose={() => setAdding(0)} />
    </Section>
  )
}

function ValuationsSection({ hid, property }: { hid: number; property: Property }) {
  const valuations = useValuations(hid, property.id)
  const [editing, setEditing] = useState<{ key: number; row?: PropertyValuation } | null>(null)
  const rows = valuations.data ?? []
  return (
    <Section title="Valuations" icon="pricetag-outline" count={valuations.data?.length} action={<Button label="Add" icon="add" kind="secondary" onPress={() => setEditing({ key: Date.now() })} testID="add-valuation" />}>
      {valuations.isPending ? (
        <Loading />
      ) : valuations.isError ? (
        <ErrorState error={valuations.error} onRetry={() => valuations.refetch()} />
      ) : rows.length === 0 ? (
        <Muted>{`No valuations yet. The value is the purchase price, ${money(property.purchasePrice)}.`}</Muted>
      ) : (
        <Ledger
          rows={rows}
          testID="valuations"
          columns={[
            { label: 'Date', value: (v) => longDate(v.date), flex: 1 },
            { label: 'Value', value: (v) => money(v.estimatedValue), align: 'right', strong: true, flex: 1 },
            { label: 'Source', value: (v) => v.source ?? '–', flex: 1.4 },
          ]}
          compact={(v) => ({ title: longDate(v.date), detail: v.source ?? 'No source', amount: money(v.estimatedValue) })}
          label={(v) => `Valuation of ${money(v.estimatedValue)} on ${longDate(v.date)}`}
          onPress={(v) => setEditing({ key: v.id, row: v })}
        />
      )}
      <ValuationSheet key={editing?.key ?? 'closed'} hid={hid} propertyId={property.id} open={!!editing} valuation={editing?.row} onClose={() => setEditing(null)} />
    </Section>
  )
}

function IncomeSection({ hid, property }: { hid: number; property: Property }) {
  const tones = useFinanceTones()
  const income = useIncome(hid, property.id)
  const [editing, setEditing] = useState<{ key: number; row?: PropertyIncome } | null>(null)
  const rows = income.data ?? []
  return (
    <Section title="Income" icon="cash-outline" count={income.data?.length} action={<Button label="Add" icon="add" kind="secondary" onPress={() => setEditing({ key: Date.now() })} testID="add-income" />}>
      {income.isPending ? (
        <Loading />
      ) : income.isError ? (
        <ErrorState error={income.error} onRetry={() => income.refetch()} />
      ) : rows.length === 0 ? (
        <Muted>No income yet. Add rent or a bond if you lease the property.</Muted>
      ) : (
        <Ledger
          rows={rows}
          testID="income"
          columns={[
            { label: 'Date', value: (i) => shortDay(i.date), flex: 1 },
            { label: 'Amount', value: (i) => money(i.amount, true), align: 'right', strong: true, tone: tones.income, flex: 1.1 },
            { label: 'Type', value: (i) => incomeCategoryLabel(i.category), flex: 0.8 },
            { label: 'Tenant', value: (i) => i.tenant ?? '–', flex: 1.2 },
            { label: 'Description', value: (i) => i.description ?? '–', flex: 1.4 },
          ]}
          totals={['Total', money(totalOf(rows), true), '', '', '']}
          compact={(i) => ({ title: [incomeCategoryLabel(i.category), i.tenant].filter(Boolean).join(' · '), detail: [longDate(i.date), i.description].filter(Boolean).join(' · '), amount: money(i.amount, true), amountColor: tones.income })}
          label={(i) => `${incomeCategoryLabel(i.category)} of ${money(i.amount, true)} on ${longDate(i.date)}`}
          onPress={(i) => setEditing({ key: i.id, row: i })}
        />
      )}
      <IncomeSheet key={editing?.key ?? 'closed'} hid={hid} propertyId={property.id} open={!!editing} income={editing?.row} onClose={() => setEditing(null)} />
    </Section>
  )
}

export function PropertyView({ hid, id }: { hid: number; id: number }) {
  const layout = useLayoutClass()
  const property = useProperty(hid, id)
  const equity = useEquity(hid, id)
  const [editing, setEditing] = useState(0)

  if (property.isPending) return <Loading />
  if (property.isError) return <ErrorState error={property.error} onRetry={() => property.refetch()} />
  const p = property.data
  const details = [`Bought ${longDate(p.purchaseDate)} for ${money(p.purchasePrice)}`, `Loan ${money(p.loanAmountOriginal)}${p.loanTermYears ? ` over ${p.loanTermYears} years` : ''}`, p.lender].filter(Boolean).join(' · ')

  const header = (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap' }}>
      <View style={{ flex: 1, minWidth: 220, gap: space.xs }}>
        <Text variant="title" role="heading" aria-level={1}>
          {p.address}
        </Text>
        <Muted>{details}</Muted>
        {p.notes ? <Muted>{p.notes}</Muted> : null}
      </View>
      <Button label="Edit" icon="create-outline" kind="secondary" onPress={() => setEditing(Date.now())} testID="edit-property" />
    </Row>
  )

  const summary = equity.isPending ? (
    <Loading />
  ) : equity.isError ? (
    <ErrorState error={equity.error} onRetry={() => equity.refetch()} />
  ) : (
    <EquityPanel hid={hid} property={p} equity={equity.data} />
  )

  const records = [<PaymentsSection key="p" hid={hid} property={p} />, <RatesSection key="r" hid={hid} property={p} />, <ValuationsSection key="v" hid={hid} property={p} />, <IncomeSection key="i" hid={hid} property={p} />]

  return (
    <View style={{ gap: space.xl }}>
      {header}
      {layout === 'expanded' ? (
        <>
          {summary}
          <Row gap={space.xl} style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1.3, gap: space.xl }}>{[records[0], records[1]]}</View>
            <View style={{ flex: 1, gap: space.xl }}>{[records[2], records[3]]}</View>
          </Row>
        </>
      ) : (
        <>
          {summary}
          {records}
        </>
      )}
      <PropertySheet key={editing || 'closed'} hid={hid} open={editing > 0} property={p} onClose={() => setEditing(0)} />
    </View>
  )
}
