import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useRecurringCosts } from '@/api/recurring'
import { CostList, CostTotals, costHref } from '@/components/finance/Recurring'
import { inUse, KIND_ICONS, KIND_LABELS, needAttention, totalsByKind } from '@/components/finance/recurringLogic'
import { CostSheet } from '@/components/finance/RecurringSheets'
import { Section } from '@/components/finance/parts'
import { Button, EmptyState, ErrorState, Loading, Row, Screen } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { useHouseholdId } from '@/lib/identity'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/** Insurance, bills, subscriptions and memberships, with the true cost of them all. */
export default function RecurringScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const hid = useHouseholdId()
  const costs = useRecurringCosts(hid)
  const [adding, setAdding] = useState(0)

  const all = costs.data ?? []
  const attention = needAttention(all, todayIso())
  const stopped = all.filter((c) => c.endedOn)
  const add = <Button label="Add a cost" icon="add" onPress={() => setAdding(Date.now())} testID="add-cost" style={{ alignSelf: 'flex-start' }} />

  const summary = (
    <>
      <CostTotals costs={all} />
      {attention.length > 0 && (
        <Section title="Needs you" icon="alert-circle-outline" count={attention.length}>
          <CostList costs={attention} />
        </Section>
      )}
    </>
  )
  const groups = (
    <>
      {totalsByKind(all)
        .filter((k) => k.count > 0)
        .map((k) => (
          <Section key={k.kind} title={KIND_LABELS[k.kind]} icon={KIND_ICONS[k.kind]} count={k.count}>
            <CostList costs={inUse(all).filter((c) => c.kind === k.kind)} />
          </Section>
        ))}
      {stopped.length > 0 && (
        <Section title="Stopped" icon="archive-outline" count={stopped.length}>
          <CostList costs={stopped} />
        </Section>
      )}
    </>
  )

  return (
    <Screen wide={layout !== 'compact'} refreshing={costs.isRefetching} onRefresh={() => costs.refetch()}>
      {costs.isPending ? (
        <Loading />
      ) : costs.isError ? (
        <ErrorState error={costs.error} onRetry={() => costs.refetch()} />
      ) : all.length === 0 ? (
        <EmptyState icon="repeat-outline" title="No recurring costs yet" body="Add your insurance, bills, subscriptions and memberships to see what they really cost, and what to put aside." action={add} />
      ) : (
        <>
          {add}
          {layout === 'expanded' ? (
            <Row gap={space.xl} style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1.4, gap: space.xl }}>{groups}</View>
              <View style={{ flex: 1, gap: space.xl }}>{summary}</View>
            </Row>
          ) : (
            <>
              {summary}
              {groups}
            </>
          )}
        </>
      )}
      <CostSheet key={adding || 'closed'} hid={hid} open={adding > 0} onClose={() => setAdding(0)} onSaved={(id) => router.push(costHref(id), KEEP_MAIN)} />
    </Screen>
  )
}
