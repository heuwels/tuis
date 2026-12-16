import { Ionicons } from '@expo/vector-icons'
import { Pressable, View } from 'react-native'
import { Muted, Row } from '@/components/ui'
import { useColors } from '@/lib/theme'


/** A rating of 1 to 5 stars, for display. */
export function Stars({ rating, size = 14, showValue }: { rating: number | null; size?: number; showValue?: boolean }) {
  const c = useColors()
  if (!rating) return null
  return (
    <Row gap={2} style={{ alignSelf: 'flex-start' }}>
      <View style={{ flexDirection: 'row', gap: 1 }} accessibilityLabel={`Rating ${rating} of 5`} role="img">
        {[1, 2, 3, 4, 5].map((n) => (
          <Ionicons key={n} name={n <= rating ? 'star' : 'star-outline'} size={size} color={n <= rating ? c.today : c.muted} />
        ))}
      </View>
      {showValue && <Muted style={{ marginLeft: 4 }}>{`${rating}/5`}</Muted>}
    </Row>
  )
}

/** Stars to choose a rating. Press the chosen star again to clear the rating. */
export function StarInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          onPress={() => onChange(value === n ? null : n)}
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
          hitSlop={4}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={value && n <= value ? 'star' : 'star-outline'} size={28} color={value && n <= value ? c.today : c.muted} />
        </Pressable>
      ))}
      {value ? <Muted style={{ marginLeft: 4 }}>{`${value}/5`}</Muted> : null}
    </View>
  )
}
