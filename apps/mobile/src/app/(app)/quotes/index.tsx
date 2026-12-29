import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useQuoteBudget, useQuotes, type Quote } from '@/api/house'
import { SearchField, SplitView } from '@/components/appliances/shared'
import { BudgetCard } from '@/components/quotes/BudgetCard'
import { QuoteCard } from '@/components/quotes/QuoteCard'
import { QuoteDetail } from '@/components/quotes/QuoteDetail'
import { QuoteFormSheet } from '@/components/quotes/QuoteForm'
import { QUOTE_STATUSES, STATUS_LABELS, statusTotals, type QuoteStatusName } from '@/components/quotes/money'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen } from '@/components/ui'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

function matches(q: Quote, text: string) {
  const t = text.trim().toLowerCase()
  return !t || [q.description, q.vendorName, q.notes].some((v) => v?.toLowerCase().includes(t))
}

export default function QuotesScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const quotes = useQuotes()
  const budget = useQuoteBudget()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<QuoteStatusName | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)

  const all = useMemo(() => quotes.data ?? [], [quotes.data])
  const totals = useMemo(() => statusTotals(all), [all])
  const list = all.filter((q) => (!status || q.status === status) && matches(q, search))

  const split = layout === 'expanded'
  const selected = picked && list.some((q) => q.id === picked) ? picked : split ? (list[0]?.id ?? null) : null
  const open = (id: number) => (split ? setPicked(id) : router.push(`/quotes/${id}` as Href, KEEP_MAIN))
  const filtered = !!search.trim() || !!status
  const refresh = () => {
    quotes.refetch()
    budget.refetch()
  }

  const listView = (
    <>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search quotes" />
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-quote" />
      </Row>
      {all.length > 0 && <BudgetCard quotes={all} budget={budget.data} />}
      <ChipRow>
        <Chip label={`All · ${all.length}`} selected={!status} onPress={() => setStatus(null)} />
        {QUOTE_STATUSES.map((s) => (
          <Chip key={s} label={`${STATUS_LABELS[s]} · ${totals[s].count}`} selected={status === s} onPress={() => setStatus(status === s ? null : s)} />
        ))}
      </ChipRow>
      {quotes.isPending ? (
        <Loading />
      ) : quotes.isError ? (
        <ErrorState error={quotes.error} onRetry={() => quotes.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title={filtered ? 'No quotes match' : 'No quotes yet'}
          body={filtered ? 'Change the search or the status.' : 'Add a quote to compare prices and keep track of the budget.'}
          action={filtered ? undefined : <Button label="Add a quote" icon="add" onPress={() => setCreating(true)} />}
        />
      ) : (
        <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
          {list.map((q) => (
            <View key={q.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <QuoteCard quote={q} selected={split && q.id === selected} onPress={() => open(q.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <QuoteFormSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={open} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={quotes.isRefetching} onRefresh={refresh}>
        {listView}
        {form}
      </Screen>
    )
  }
  return (
    <SplitView
      list={listView}
      refreshing={quotes.isRefetching}
      onRefresh={refresh}
      detail={selected ? <QuoteDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose a quote.</Muted>}>
      {form}
    </SplitView>
  )
}
