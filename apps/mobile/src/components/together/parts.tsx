import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Activity } from '@/api/together'
import { Chip, Muted, Row, Text } from '@/components/ui'
import { radius, space, useColors } from '@/lib/theme'
import { CATEGORY_LABELS, COST_LABELS, DURATION_LABELS, label, STATUS_LABELS } from './logic'
import { mediaLine, mediaOf, tmdbImage } from './media'
import { categoryColor, categoryIcon, imageUri, tint } from './meta'

/** A round icon in the colour of the category. */
export function CategoryBadge({ category, size = 44 }: { category: string; size?: number }) {
  const c = useColors()
  const color = categoryColor(category, c.accent)
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: tint(color), alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={categoryIcon(category)} size={size * 0.48} color={color} />
    </View>
  )
}

export function Stars({ rating, size = 14 }: { rating: number | null; size?: number }) {
  const c = useColors()
  if (!rating) return null
  return (
    <View role="img" accessibilityLabel={`${rating} of 5 stars`} style={{ flexDirection: 'row', gap: 1, flexShrink: 0 }}>
      {Array.from({ length: 5 }, (_, i) => (
        <Ionicons key={i} name={i < rating ? 'star' : 'star-outline'} size={size} color={c.today} />
      ))}
    </View>
  )
}

/** Tap a star to rate. Tap the same star again to clear the rating. */
export function StarInput({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" color={c.textSoft}>
        Rating
      </Text>
      <Row gap={space.xs}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            onPress={() => onChange(value === n ? null : n)}
            role="button"
            aria-pressed={value === n}
            accessibilityLabel={`Rate ${n} of 5`}
            hitSlop={4}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={value !== null && n <= value ? 'star' : 'star-outline'} size={30} color={c.today} />
          </Pressable>
        ))}
      </Row>
    </View>
  )
}

export function StatusChip({ status }: { status: string }) {
  const c = useColors()
  const color = status === 'completed' ? c.done : status === 'planned' ? c.today : c.muted
  return <Chip label={label(STATUS_LABELS, status) || status} color={color} />
}

/** The short facts of an activity, for one line under the title. */
export function factsLine(a: Activity): string {
  const media = mediaOf(a)
  return [media ? mediaLine(media) : label(CATEGORY_LABELS, a.category), label(COST_LABELS, a.estimatedCost), label(DURATION_LABELS, a.duration), a.location].filter(Boolean).join(' · ')
}

export function ActivityCard({ activity, selected, onPress }: { activity: Activity; selected?: boolean; onPress: () => void }) {
  const c = useColors()
  const own = imageUri(activity.imageUrl)
  // A picture that the household chose wins over the poster.
  const poster = own ? null : tmdbImage(mediaOf(activity)?.posterPath, 'w185')
  const image = own ?? poster
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={activity.title}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.md,
          padding: space.md,
          minHeight: 72,
          borderRadius: radius.lg,
          backgroundColor: selected ? c.accentSoft : c.surface,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.line,
        },
        pressed && { opacity: 0.85 },
      ]}>
      {image ? (
        <Image source={{ uri: image }} style={{ width: 48, height: poster ? 72 : 48, borderRadius: radius.md, backgroundColor: c.surface2 }} contentFit="cover" accessibilityIgnoresInvertColors />
      ) : (
        <CategoryBadge category={activity.category} size={48} />
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
            {activity.title}
          </Text>
          <Stars rating={activity.rating} size={12} />
        </Row>
        <Muted numberOfLines={1}>{factsLine(activity)}</Muted>
        {activity.notes ? (
          <Muted numberOfLines={1} style={{ fontStyle: 'italic' }}>
            {activity.notes}
          </Muted>
        ) : null}
      </View>
    </Pressable>
  )
}

/** A label and a row of chips. One choice, or none when `allowNone` is set. */
export function ChoiceChips({ title, options, value, onChange, allowNone, labels }: { title: string; options: readonly string[]; value: string | null; onChange: (value: string | null) => void; allowNone?: boolean; labels?: Record<string, string> }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }} role="group" aria-label={title}>
      <Text variant="label" color={c.textSoft}>
        {title}
      </Text>
      <Row style={{ flexWrap: 'wrap' }}>
        {options.map((o) => (
          <Chip key={o} label={labels?.[o] ?? o} selected={value === o} onPress={() => onChange(allowNone && value === o ? null : o)} />
        ))}
      </Row>
    </View>
  )
}
