import { Pressable, View } from 'react-native'
import type { Quote } from '@/api/house'
import { ListCard, Pill, type Tone } from '@/components/appliances/shared'
import { mediumDate } from '@/components/appliances/warranty'
import { Muted, Row, Text } from '@/components/ui'
import { space } from '@/lib/theme'
import { money, statusLabel, type QuoteStatusName } from './money'

export const STATUS_TONES: Record<QuoteStatusName, Tone> = { pending: 'warn', accepted: 'good', rejected: 'bad', archived: 'quiet' }

export function StatusPill({ status }: { status: string }) {
  return <Pill label={statusLabel(status)} tone={STATUS_TONES[status as QuoteStatusName] ?? 'info'} />
}

export function breakdown(q: Pick<Quote, 'labour' | 'materials' | 'other'>): string {
  return [q.labour != null && `Labour ${money(q.labour, true)}`, q.materials != null && `Materials ${money(q.materials, true)}`, q.other != null && `Other ${money(q.other, true)}`].filter(Boolean).join(' · ')
}

export function QuoteCard({ quote: q, selected, onPress }: { quote: Quote; selected?: boolean; onPress: () => void }) {
  const parts = breakdown(q)
  return (
    <ListCard onPress={onPress} selected={selected} label={`${q.description}, ${money(q.total, true)}, ${statusLabel(q.status)}`}>
      <Row style={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {q.description}
          </Text>
          <Muted numberOfLines={1}>{[q.vendorName ?? 'No vendor', q.receivedDate && mediumDate(q.receivedDate)].filter(Boolean).join(' · ')}</Muted>
        </View>
        <View style={{ alignItems: 'flex-end', gap: space.xs }}>
          <Text variant="heading">{money(q.total, true)}</Text>
          <StatusPill status={q.status} />
        </View>
      </Row>
      {parts ? <Muted>{parts}</Muted> : null}
    </ListCard>
  )
}

/** A compact row for a list of quotes inside a card, for example on a vendor. */
export function QuoteRow({ quote: q, onPress }: { quote: Quote; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={q.description} style={({ pressed }) => [{ padding: space.md }, pressed && { opacity: 0.7 }]}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {q.description}
          </Text>
          {q.receivedDate ? <Muted>{mediumDate(q.receivedDate)}</Muted> : null}
        </View>
        <View style={{ alignItems: 'flex-end', gap: space.xs }}>
          <Text variant="bodyStrong">{money(q.total, true)}</Text>
          <StatusPill status={q.status} />
        </View>
      </Row>
    </Pressable>
  )
}
