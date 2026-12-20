import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useCreateSite, useSite, useSites, type SiteFeature } from '@/api/sites'
import { Pill } from '@/components/appliances/shared'
import { FeatureSheet } from '@/components/site/FeatureSheet'
import { HistorySheet } from '@/components/site/HistorySheet'
import { PhotoButton } from '@/components/site/PhotoButton'
import { SiteDrawing } from '@/components/site/SiteDrawing'
import { Button, Card, Chip, ChipRow, EmptyState, ErrorState, Field, Loading, Muted, Row, Screen, SectionHeader, Sheet, Text } from '@/components/ui'
import { ACCURACY_LABELS, featureTitle, groupFeatures, metricsText } from '@/lib/site/labels'
import { space, useColors, useLayoutClass } from '@/lib/theme'

function NewSiteSheet({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (id: number) => void }) {
  const create = useCreateSite()
  const [name, setName] = useState('')
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="New site plan"
      footer={<Button label="Create" onPress={() => create.mutate({ name: name.trim() }, { onSuccess: (s) => onCreated(s.id) })} disabled={!name.trim()} busy={create.isPending} testID="site-create" />}>
      <Field label="Name" value={name} onChangeText={setName} placeholder="For example 12 Wattle St" autoFocus testID="site-name" />
      <Muted>Claude draws the shapes. Use the draw-site prompt of the Tuis MCP server, with a photo of the block from above.</Muted>
      {create.error ? <Muted role="alert">{create.error.message}</Muted> : null}
    </Sheet>
  )
}

function FeatureRow({ feature, onPress }: { feature: SiteFeature; onPress: () => void }) {
  const c = useColors()
  const sizes = metricsText(feature.metrics, feature.kind)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={featureTitle(feature)} style={({ pressed }) => [{ paddingVertical: space.sm, gap: 2 }, pressed && { opacity: 0.7 }]} testID={`feature-${feature.key}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {featureTitle(feature)}
        </Text>
        {feature.accuracy !== 'measured' && <Pill label={feature.accuracy === 'traced' ? 'Traced' : 'Guessed'} tone={feature.accuracy === 'traced' ? 'quiet' : 'warn'} />}
        <Ionicons name="chevron-forward" size={16} color={c.muted} />
      </Row>
      {sizes ? <Muted>{sizes}</Muted> : null}
    </Pressable>
  )
}

export default function SiteScreen() {
  const c = useColors()
  const layout = useLayoutClass()
  const sites = useSites()
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [history, setHistory] = useState(false)
  const [photo, setPhoto] = useState(true)
  const [open, setOpen] = useState<string | null>(null)

  const list = sites.data ?? []
  const siteId = picked && list.some((s) => s.id === picked) ? picked : (list[0]?.id ?? null)
  const site = useSite(siteId)
  const feature = site.data?.features.find((f) => f.key === open) ?? null
  const counts = { measured: 0, traced: 0, guessed: 0 }
  for (const f of site.data?.features ?? []) counts[f.accuracy]++

  const newSheet = <NewSiteSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onCreated={(id) => (setPicked(id), setCreating(false))} />

  if (sites.isPending) return <Loading />
  if (sites.isError) return <ErrorState error={sites.error} onRetry={() => sites.refetch()} />
  if (list.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon="map-outline"
          title="No site plan yet"
          body="A site plan is a drawing of the block and the house, with real sizes. Claude draws it from a photo from above, then plans projects with it."
          action={<Button label="Start a site plan" icon="add" onPress={() => setCreating(true)} testID="site-start" />}
        />
        {newSheet}
      </Screen>
    )
  }

  const s = site.data
  return (
    <Screen wide={layout !== 'compact'} refreshing={site.isRefetching} onRefresh={() => (sites.refetch(), site.refetch())}>
      {list.length > 1 && (
        <ChipRow>
          {list.map((x) => (
            <Chip key={x.id} label={x.name} selected={x.id === siteId} onPress={() => setPicked(x.id)} />
          ))}
        </ChipRow>
      )}
      {site.isPending || !s ? (
        site.isError ? <ErrorState error={site.error} onRetry={() => site.refetch()} /> : <Loading />
      ) : (
        <View style={{ gap: space.lg }}>
          <View style={{ gap: space.xs }}>
            <Text variant="title" accessibilityRole="header">
              {s.name}
            </Text>
            <Muted>{[`${s.features.length} features`, counts.measured && `${counts.measured} measured`, counts.traced && `${counts.traced} traced`, counts.guessed && `${counts.guessed} guessed`].filter(Boolean).join(' · ')}</Muted>
          </View>

          {s.features.length === 0 && !s.backdrop ? (
            <Card style={{ gap: space.xs, borderColor: c.accent }}>
              <Row>
                <Ionicons name="sparkles-outline" size={18} color={c.accent} />
                <Text variant="bodyStrong">Draw it with Claude</Text>
              </Row>
              <Muted>Add a photo of the block from above: a satellite screenshot, or the plan from the sale. Then use the draw-site prompt of the Tuis MCP server. Claude traces the photo and asks you for one real length.</Muted>
            </Card>
          ) : (
            <SiteDrawing siteId={s.id} options={{ backdrop: photo && !!s.backdrop, outline: photo && !!s.backdrop }} label={`Drawing of ${s.name}`} />
          )}

          <Row style={{ flexWrap: 'wrap' }}>
            <PhotoButton site={s} />
            {s.backdrop && <Button label={photo ? 'Hide the photo' : 'Show the photo'} kind="ghost" icon={photo ? 'eye-off-outline' : 'eye-outline'} onPress={() => setPhoto((p) => !p)} />}
            <Button label="History" kind="secondary" icon="time-outline" onPress={() => setHistory(true)} testID="site-history" />
            <Button label="New site" kind="ghost" icon="add" onPress={() => setCreating(true)} />
          </Row>

          {groupFeatures(s.features).map((g) => (
            <View key={g.title}>
              <SectionHeader title={g.title} count={g.features.length} />
              {g.features.map((f) => (
                <FeatureRow key={f.key} feature={f} onPress={() => setOpen(f.key)} />
              ))}
            </View>
          ))}
          {counts.guessed + counts.traced > 0 && <Muted>{`${ACCURACY_LABELS.traced} and ${ACCURACY_LABELS.guessed.toLowerCase()} sizes can be wrong. Measure the ones that matter for a project, and mark them Measured.`}</Muted>}
          <HistorySheet siteId={s.id} open={history} onClose={() => setHistory(false)} />
          {feature && <FeatureSheet key={feature.key} siteId={s.id} feature={feature} onClose={() => setOpen(null)} />}
        </View>
      )}
      {newSheet}
    </Screen>
  )
}
