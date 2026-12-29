import { useState } from 'react'
import { View } from 'react-native'
import { useSaveActivity, type Activity, type ActivityInput } from '@/api/together'
import { Button, Chip, Field, Row, Sheet, Text } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import {
  ACTIVITY_CATEGORIES,
  ACTIVITY_COSTS,
  ACTIVITY_DURATIONS,
  ACTIVITY_PRIORITIES,
  ACTIVITY_SEASONS,
  ACTIVITY_STATUSES,
  CATEGORY_LABELS,
  COST_LONG_LABELS,
  DURATION_LABELS,
  inputFromActivity,
  isIsoDate,
  PRIORITY_LABELS,
  SEASON_LABELS,
  STATUS_LABELS,
} from './logic'
import { ChoiceChips, StarInput } from './parts'
import { TitlePicker } from './TitlePicker'

export type FormPreset = Partial<ActivityInput>

const blank = (preset: FormPreset = {}): ActivityInput => ({
  title: '',
  category: 'activity',
  imageUrl: null,
  notes: null,
  status: 'wishlist',
  url: null,
  location: null,
  estimatedCost: null,
  duration: null,
  season: null,
  priority: 'medium',
  completedDate: null,
  rating: null,
  review: null,
  media: null,
  ...preset,
})

const hasDetails = (v: ActivityInput) => !!(v.url || v.location || v.imageUrl || v.estimatedCost || v.duration || v.season || v.priority !== 'medium')

/**
 * Add or edit an activity. Remount it with a new `key` to start again.
 * `preset` sets fields at the start, for example status "completed" for "We did it".
 */
export function ActivityFormSheet({ open, activity, preset, onClose, onSaved }: { open: boolean; activity?: Activity | null; preset?: FormPreset; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const layout = useLayoutClass()
  const save = useSaveActivity()
  const [v, setV] = useState<ActivityInput>(() => (activity ? inputFromActivity(activity, preset) : blank(preset)))
  const [more, setMore] = useState(() => hasDetails(v))
  const [errors, setErrors] = useState<{ title?: string; completedDate?: string }>({})
  const set = <K extends keyof ActivityInput>(key: K, value: ActivityInput[K]) => setV((old) => ({ ...old, [key]: value }))
  const text = (key: 'notes' | 'url' | 'location' | 'imageUrl' | 'review') => (value: string) => set(key, value || null)
  const today = todayIso()

  const setStatus = (status: string | null) => {
    if (!status) return
    setV((old) => ({ ...old, status, completedDate: status === 'completed' ? (old.completedDate ?? today) : old.completedDate }))
  }

  const submit = () => {
    const title = v.title.trim()
    const next: typeof errors = {}
    if (!title) next.title = 'Type a title.'
    if (v.status === 'completed' && v.completedDate && !isIsoDate(v.completedDate)) next.completedDate = 'Type the date as YYYY-MM-DD.'
    setErrors(next)
    if (Object.keys(next).length) return
    const trim = (s: string | null) => s?.trim() || null
    const input: ActivityInput = {
      ...v,
      title,
      notes: trim(v.notes),
      url: trim(v.url),
      location: trim(v.location),
      imageUrl: trim(v.imageUrl),
      review: trim(v.review),
      // The film data belongs only to a film or show.
      media: v.category === 'film' ? v.media : null,
    }
    save.mutate(
      { id: activity?.id, input },
      {
        onSuccess: (id) => {
          haptics.success()
          onClose()
          onSaved?.(id)
        },
      },
    )
  }

  const two = layout !== 'compact'
  const pair = (a: React.ReactNode, b: React.ReactNode) =>
    two ? (
      <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>{a}</View>
        <View style={{ flex: 1 }}>{b}</View>
      </Row>
    ) : (
      <>
        {a}
        {b}
      </>
    )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={!activity ? 'Add an idea' : preset?.status === 'completed' && activity.status !== 'completed' ? 'We did it' : 'Edit'}
      footer={
        <>
          {save.error ? (
            <Text variant="small" color={c.error} role="alert">
              {save.error.message}
            </Text>
          ) : null}
          <Button label={activity ? 'Save' : 'Add to our list'} icon="heart" onPress={submit} busy={save.isPending} testID="save-activity" />
        </>
      }>
      <Field label="Title" value={v.title} onChangeText={(t) => set('title', t)} placeholder="For example, a picnic at the botanic garden" error={errors.title} testID="activity-title" autoFocus={!activity} returnKeyType="done" />
      <ChoiceChips title="Category" options={ACTIVITY_CATEGORIES} labels={CATEGORY_LABELS} value={v.category} onChange={(x) => x && set('category', x)} />
      {/* "We did it" asks only about the evening, so it has no search. */}
      {v.category === 'film' && !(activity && preset) && (
        <TitlePicker title={v.title} value={v.media ?? null} onChange={(media) => setV((old) => ({ ...old, media, title: media?.title ?? old.title }))} />
      )}
      <ChoiceChips title="Status" options={ACTIVITY_STATUSES} labels={STATUS_LABELS} value={v.status} onChange={setStatus} />
      <Field label="Notes" value={v.notes ?? ''} onChangeText={text('notes')} placeholder="Details and ideas" multiline />

      {v.status === 'completed' && (
        <View style={{ gap: space.lg, padding: space.md, borderRadius: radius.md, backgroundColor: c.accentSoft }}>
          <Text variant="bodyStrong">How was it?</Text>
          <Field label="Date done" value={v.completedDate ?? ''} onChangeText={(t) => set('completedDate', t || null)} placeholder="YYYY-MM-DD" error={errors.completedDate} autoCapitalize="none" testID="activity-date" />
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label="Today" selected={v.completedDate === today} onPress={() => set('completedDate', today)} />
            <Chip label="Yesterday" selected={v.completedDate === addDays(today, -1)} onPress={() => set('completedDate', addDays(today, -1))} />
            <Chip label="Last week" selected={v.completedDate === addDays(today, -7)} onPress={() => set('completedDate', addDays(today, -7))} />
          </Row>
          <StarInput value={v.rating} onChange={(r) => set('rating', r)} />
          <Field label="Review" value={v.review ?? ''} onChangeText={text('review')} placeholder="What did you love? What can be better next time?" multiline testID="activity-review" />
        </View>
      )}

      {more ? (
        <>
          {pair(
            <Field label="Place or address" value={v.location ?? ''} onChangeText={text('location')} placeholder="For example, Katoomba NSW" />,
            <Field label="Link" value={v.url ?? ''} onChangeText={text('url')} placeholder="https://" autoCapitalize="none" keyboardType="url" />,
          )}
          <Field label="Image link" value={v.imageUrl ?? ''} onChangeText={text('imageUrl')} placeholder="https://" autoCapitalize="none" keyboardType="url" />
          <ChoiceChips title="Priority" options={ACTIVITY_PRIORITIES} labels={PRIORITY_LABELS} value={v.priority} onChange={(x) => set('priority', x ?? 'medium')} />
          <ChoiceChips title="Cost" options={ACTIVITY_COSTS} labels={COST_LONG_LABELS} value={v.estimatedCost} onChange={(x) => set('estimatedCost', x)} allowNone />
          <ChoiceChips title="Time needed" options={ACTIVITY_DURATIONS} labels={DURATION_LABELS} value={v.duration} onChange={(x) => set('duration', x)} allowNone />
          <ChoiceChips title="Best season" options={ACTIVITY_SEASONS} labels={SEASON_LABELS} value={v.season} onChange={(x) => set('season', x)} allowNone />
        </>
      ) : (
        <Button label="Add more details" kind="ghost" icon="add-circle-outline" onPress={() => setMore(true)} testID="activity-more" />
      )}
    </Sheet>
  )
}
