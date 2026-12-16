import { Ionicons } from '@expo/vector-icons'
import { View } from 'react-native'
import type { Quote, QuoteBudget } from '@/api/house'
import { toneColors } from '@/components/appliances/shared'
import { Card, Muted, ProgressBar, Row, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { STATUS_TONES } from './QuoteCard'
import { budgetAfterPending, money, QUOTE_STATUSES, STATUS_LABELS, statusTotals } from './money'

/** A signed amount: "-$70" for a negative amount. */
const signed = (n: number) => (n < 0 ? `-${money(Math.abs(n))}` : money(n))

/**
 * The totals of the quotes by status, and the pending quotes against the
 * Home Maintenance budget from Actual Budget. The budget part shows only
 * when the server has a budget.
 */
export function BudgetCard({ quotes, budget }: { quotes: Quote[]; budget: QuoteBudget | undefined }) {
  const c = useColors()
  const totals = statusTotals(quotes)
  const pending = totals.pending.total
  const hasBudget = !!budget?.found
  const result = hasBudget ? budgetAfterPending(budget.remaining, pending) : null
  const bad = toneColors(c, 'bad').fg
  const good = toneColors(c, 'good').fg

  return (
    <Card style={{ gap: space.md }} accessibilityLabel="Quote totals">
      {hasBudget && result && (
        <>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: space.md }}>
            <Row style={{ alignItems: 'flex-start', gap: space.md }}>
              <Ionicons name="wallet-outline" size={22} color={result.overBudget ? bad : c.accent} style={{ marginTop: 4 }} />
              <View>
                <Muted>{`${budget.categoryName ?? 'Budget'} balance`}</Muted>
                <Text variant="title" color={result.overBudget ? bad : good} testID="budget-remaining">
                  {signed(budget.remaining)}
                </Text>
                <Muted>{`${money(Math.abs(budget.spent))} spent of ${money(budget.budgeted)}`}</Muted>
              </View>
            </Row>
            {pending > 0 && (
              <View style={{ alignItems: 'flex-end' }}>
                <Muted>After pending quotes</Muted>
                <Text variant="heading" color={result.pendingExceeds ? bad : good} testID="budget-after-pending">
                  {signed(result.after)}
                </Text>
              </View>
            )}
          </Row>
          {pending > 0 && budget.remaining > 0 && (
            <View style={{ gap: space.xs }}>
              <ProgressBar value={pending / budget.remaining} color={result.pendingExceeds ? bad : c.today} />
              <Muted>
                {result.pendingExceeds
                  ? `The pending quotes are ${money(-result.after)} more than the balance.`
                  : `The pending quotes use ${Math.round((pending / budget.remaining) * 100)}% of the balance.`}
              </Muted>
            </View>
          )}
        </>
      )}
      <Row style={{ flexWrap: 'wrap', gap: space.lg, alignItems: 'flex-start' }}>
        {QUOTE_STATUSES.filter((s) => totals[s].count > 0 || s === 'pending').map((s) => (
          <View key={s} style={{ gap: 2, minWidth: 96 }}>
            <Text variant="small" color={toneColors(c, STATUS_TONES[s]).fg}>
              {`${STATUS_LABELS[s]} · ${totals[s].count}`}
            </Text>
            <Text variant="bodyStrong">{money(totals[s].total)}</Text>
          </View>
        ))}
      </Row>
    </Card>
  )
}
