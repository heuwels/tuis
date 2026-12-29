import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { useActivity, useDeleteActivity, useSaveActivity, type Activity } from '@/api/together'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, Divider, ErrorState, Loading, Muted, Row, Text, type IconName } from '@/components/ui'
import { shortDate, todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { ActivityFormSheet, type FormPreset } from './ActivityForm'
import { CATEGORY_LABELS, COST_LONG_LABELS, DURATION_LABELS, inputFromActivity, label, PRIORITY_LABELS, SEASON_LABELS } from './logic'
import { mediaLine, mediaOf, tmdbImage, tmdbPage } from './media'
import { categoryColor, imageUri } from './meta'
import { CategoryBadge, Stars, StatusChip } from './parts'
import { Poster } from './TitlePicker'

function Fact({ icon, title, value }: { icon: IconName; title: string; value: string | null | undefined }) {
  const c = useColors()
  if (!value) return null
  return (
    <Row style={{ alignItems: 'flex-start', minWidth: 150, flexGrow: 1, flexBasis: '45%' }}>
      <Ionicons name={icon} size={18} color={c.muted} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Muted>{title}</Muted>
        <Text>{value}</Text>
      </View>
    </Row>
  )
}

/** The detail of one activity, with its actions. It loads the activity by ID. */
export function ActivityDetail({ id, onDeleted }: { id: number; onDeleted: () => void }) {
  const query = useActivity(id)
  if (query.isPending) return <Loading />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />
  return <ActivityDetailView activity={query.data} onDeleted={onDeleted} />
}

function ActivityDetailView({ activity: a, onDeleted }: { activity: Activity; onDeleted: () => void }) {
  const c = useColors()
  const layout = useLayoutClass()
  const save = useSaveActivity()
  const remove = useDeleteActivity()
  const [form, setForm] = useState<{ preset?: FormPreset; n: number } | null>(null)
  const media = mediaOf(a)
  // A picture that the household chose wins over the TMDB picture.
  const image = imageUri(a.imageUrl) ?? tmdbImage(media?.backdropPath, 'w780')
  const done = a.status === 'completed'

  const openForm = (preset?: FormPreset) => setForm((old) => ({ preset, n: (old?.n ?? 0) + 1 }))
  const plan = () => save.mutate({ id: a.id, input: inputFromActivity(a, { status: 'planned' }) }, { onSuccess: () => haptics.tap() })
  const del = async () => {
    if (!(await confirm(`Delete “${a.title}”?`, 'You cannot undo this.', 'Delete'))) return
    remove.mutate(a.id, { onSuccess: onDeleted })
  }
  const openLink = () => a.url && void Linking.openURL(/^https?:\/\//i.test(a.url) ? a.url : `https://${a.url}`)

  return (
    <View style={{ gap: space.lg }}>
      {image ? (
        <Image source={{ uri: image }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: c.surface2 }} contentFit="cover" accessibilityLabel={a.title} />
      ) : null}

      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        {media?.posterPath ? <Poster path={media.posterPath} width={layout === 'compact' ? 88 : 120} /> : !image && <CategoryBadge category={a.category} size={52} />}
        <View style={{ flex: 1, gap: space.sm }}>
          <Text variant={layout === 'compact' ? 'heading' : 'title'} role="heading" aria-level={1}>
            {a.title}
          </Text>
          {media ? <Muted>{mediaLine(media)}</Muted> : null}
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label={label(CATEGORY_LABELS, a.category)} color={categoryColor(a.category, c.accent)} />
            <StatusChip status={a.status} />
            {a.priority && a.priority !== 'medium' ? <Chip label={`${label(PRIORITY_LABELS, a.priority)} priority`} icon="flag-outline" /> : null}
          </Row>
          <Stars rating={a.rating} size={18} />
        </View>
      </Row>

      {/* The next step for the couple. */}
      {!done && (
        <Row style={{ flexWrap: 'wrap' }}>
          <Button label="We did it" icon="heart" onPress={() => openForm({ status: 'completed', completedDate: a.completedDate ?? todayIso() })} testID="activity-done" style={{ flexGrow: 1 }} />
          {a.status === 'wishlist' && <Button label="Plan it" kind="secondary" icon="calendar-outline" onPress={plan} busy={save.isPending} testID="activity-plan" style={{ flexGrow: 1 }} />}
        </Row>
      )}
      {save.error ? <ErrorState error={save.error} /> : null}

      {a.notes ? <Text>{a.notes}</Text> : null}

      {media ? (
        <View style={{ gap: space.sm }} testID="activity-media">
          {media.overview ? <Text>{media.overview}</Text> : null}
          {media.genres.length ? <Muted>{media.genres.join(', ')}</Muted> : null}
          {media.score ? <Muted>{`TMDB score: ${media.score.toFixed(1)} of 10`}</Muted> : null}
          <Button label="See it on TMDB" kind="ghost" icon="open-outline" onPress={() => void Linking.openURL(tmdbPage(media))} style={{ alignSelf: 'flex-start' }} />
        </View>
      ) : null}

      <Row style={{ flexWrap: 'wrap', alignItems: 'flex-start' }} gap={space.lg}>
        <Fact icon="location-outline" title="Place" value={a.location} />
        <Fact icon="wallet-outline" title="Cost" value={label(COST_LONG_LABELS, a.estimatedCost)} />
        <Fact icon="time-outline" title="Time needed" value={label(DURATION_LABELS, a.duration)} />
        <Fact icon="leaf-outline" title="Best season" value={label(SEASON_LABELS, a.season)} />
        <Fact icon="checkmark-circle-outline" title="Done on" value={a.completedDate ? shortDate(a.completedDate) : null} />
      </Row>

      {a.url ? <Button label="Open the link" kind="ghost" icon="open-outline" onPress={openLink} style={{ alignSelf: 'flex-start' }} /> : null}

      {a.review ? (
        <Card style={{ backgroundColor: c.accentSoft, borderColor: c.accentSoft }}>
          <Row>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={c.accent} />
            <Text variant="label" color={c.accent} style={{ textTransform: 'uppercase' }}>
              Our review
            </Text>
          </Row>
          {a.review.split('\n').map((line, i) => (
            <Text key={i}>{line}</Text>
          ))}
        </Card>
      ) : null}

      <Divider />
      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => openForm()} testID="edit-activity" />
        <Button label="Delete" kind="ghost" icon="trash-outline" onPress={del} busy={remove.isPending} testID="delete-activity" />
      </Row>
      {remove.error ? <ErrorState error={remove.error} /> : null}

      <ActivityFormSheet key={form ? `form-${form.n}` : 'closed'} open={!!form} activity={a} preset={form?.preset} onClose={() => setForm(null)} />
    </View>
  )
}
