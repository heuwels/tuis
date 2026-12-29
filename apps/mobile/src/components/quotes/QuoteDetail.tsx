import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useDeleteQuote, useQuote, useQuoteBudget, useSetQuoteStatus, type QuoteStatus } from '@/api/house'
import { Fact, Facts, IconTile, NotesBox, toneColors } from '@/components/appliances/shared'
import { longDate } from '@/components/appliances/warranty'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, ErrorState, Loading, Muted, Row, SectionHeader, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { StatusPill } from './QuoteCard'
import { QuoteFormSheet } from './QuoteForm'
import { money, QUOTE_STATUSES, STATUS_LABELS } from './money'
import { KEEP_MAIN } from '@/lib/nav'

export function QuoteDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const c = useColors()
  const router = useRouter()
  const quote = useQuote(id)
  const budget = useQuoteBudget()
  const setStatus = useSetQuoteStatus()
  const remove = useDeleteQuote()
  const [editing, setEditing] = useState(false)

  if (quote.isPending) return <Loading />
  if (quote.isError) return <ErrorState error={quote.error} onRetry={() => quote.refetch()} />
  const q = quote.data
  const hasParts = q.labour != null || q.materials != null || q.other != null
  const change = (status: QuoteStatus) => {
    if (status === q.status) return
    haptics.tap()
    setStatus.mutate({ id: q.id, status })
  }
  const onDelete = async () => {
    if (await confirm('Delete this quote?', `Delete the quote "${q.description}" from ${q.vendorName ?? 'an unknown vendor'}. You cannot undo this.`, 'Delete')) remove.mutate(q.id, { onSuccess: onDeleted })
  }
  const b = budget.data?.found ? budget.data : null

  return (
    <View style={{ gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="document-text-outline" size={52} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text variant="title" accessibilityRole="header">
            {q.description}
          </Text>
          <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
            <StatusPill status={q.status} />
            {q.vendorId && q.vendorName ? (
              <Chip label={q.vendorName} icon="construct-outline" onPress={() => router.push(`/vendors/${q.vendorId}` as Href, KEEP_MAIN)} />
            ) : (
              <Muted>No vendor</Muted>
            )}
          </Row>
        </View>
      </Row>

      <Card style={{ backgroundColor: c.surface2 }}>
        <Muted>Total</Muted>
        <Text variant="title" style={{ fontSize: 34, lineHeight: 40 }} testID="quote-total-amount">
          {money(q.total, true)}
        </Text>
        {b && q.status === 'pending' ? (
          <Muted style={{ color: b.remaining - q.total < 0 ? toneColors(c, 'bad').fg : c.muted }}>
            {b.remaining - q.total < 0
              ? `This quote is ${money(q.total - b.remaining)} more than the ${b.categoryName ?? 'budget'} balance.`
              : `The ${b.categoryName ?? 'budget'} balance after this quote is ${money(b.remaining - q.total)}.`}
          </Muted>
        ) : null}
      </Card>

      {hasParts && (
        <View style={{ gap: space.sm }}>
          <SectionHeader title="Cost breakdown" />
          <Facts>
            {q.labour != null && <Fact label="Labour" value={money(q.labour, true)} />}
            {q.materials != null && <Fact label="Materials" value={money(q.materials, true)} />}
            {q.other != null && <Fact label="Other" value={money(q.other, true)} />}
          </Facts>
        </View>
      )}

      {q.receivedDate ? <Muted variant="body">{`Received ${longDate(q.receivedDate)}`}</Muted> : null}

      {q.status === 'pending' && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Button label="Accept quote" icon="checkmark-circle-outline" onPress={() => change('accepted')} style={{ flexGrow: 1 }} testID="accept-quote" />
          <Button label="Reject quote" kind="secondary" icon="close-circle-outline" onPress={() => change('rejected')} style={{ flexGrow: 1 }} testID="reject-quote" />
        </Row>
      )}

      <View style={{ gap: space.sm }}>
        <SectionHeader title="Status" />
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {QUOTE_STATUSES.map((s) => (
            <Chip key={s} label={STATUS_LABELS[s]} selected={q.status === s} onPress={() => change(s)} />
          ))}
        </Row>
        {setStatus.isError && (
          <Muted style={{ color: c.error }} role="alert">
            {setStatus.error.message}
          </Muted>
        )}
      </View>

      {q.notes ? <NotesBox text={q.notes} /> : null}

      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setEditing(true)} testID="edit-quote" />
        <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} busy={remove.isPending} testID="delete-quote" />
      </Row>

      <QuoteFormSheet key={editing ? 'edit' : 'closed'} open={editing} quote={q} onClose={() => setEditing(false)} />
    </View>
  )
}
