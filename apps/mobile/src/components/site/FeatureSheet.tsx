import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { useAppliances } from '@/api/house'
import { useInventory } from '@/api/inventory'
import { useRemoveFeature, useUpdateFeature, type Accuracy, type SiteFeature } from '@/api/sites'
import { useVehicles } from '@/api/vehicles'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Chip, ChipRow, Field, Muted, Row, SectionHeader, Sheet, Text } from '@/components/ui'
import { ACCURACIES } from '@/lib/site/geometry'
import { ACCURACY_LABELS, KIND_LABELS, featureTitle, metricsText } from '@/lib/site/labels'
import { space, useColors } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/**
 * One feature of the site plan. The household can change the name, the notes
 * and how sure the sizes are. SiteMap moves it. Claude changes the shapes.
 */
export function FeatureSheet({ siteId, feature, onClose }: { siteId: number; feature: SiteFeature; onClose: () => void }) {
  const c = useColors()
  const update = useUpdateFeature(siteId)
  const remove = useRemoveFeature(siteId)
  const router = useRouter()
  const inventory = useInventory()
  const appliances = useAppliances()
  const vehicles = useVehicles('')
  const [name, setName] = useState(feature.name ?? '')
  const [notes, setNotes] = useState(feature.notes ?? '')
  const [accuracy, setAccuracy] = useState<Accuracy>(feature.accuracy)
  const isHere = (x: { siteId: number | null; featureKey: string | null }) => x.siteId === siteId && x.featureKey === feature.key
  const here: { key: string; text: string; href?: string }[] = [
    ...(appliances.data ?? []).filter(isHere).map((a) => ({ key: `appliance-${a.id}`, text: a.name, href: `/appliances/${a.id}` })),
    ...(vehicles.data ?? []).filter(isHere).map((v) => ({ key: `vehicle-${v.id}`, text: v.name, href: `/vehicles/${v.id}` })),
    ...(inventory.data ?? []).filter(isHere).map((i) => ({ key: `item-${i.id}`, text: [i.name, i.spot].filter(Boolean).join(' · ') })),
  ]
  const go = (href: string) => {
    onClose()
    router.push(href as Href, KEEP_MAIN)
  }
  const sizes = metricsText(feature.metrics, feature.kind)
  const sides = feature.metrics.sides && feature.metrics.sides.length > 1 && feature.metrics.sides.length <= 12 ? feature.metrics.sides : null

  const save = () => {
    const body: { name?: string | null; notes?: string | null; accuracy?: Accuracy } = {}
    if (name.trim() !== (feature.name ?? '')) body.name = name.trim() || null
    if (notes.trim() !== (feature.notes ?? '')) body.notes = notes.trim() || null
    if (accuracy !== feature.accuracy) body.accuracy = accuracy
    if (Object.keys(body).length === 0) return onClose()
    update.mutate({ key: feature.key, body }, { onSuccess: onClose })
  }

  const onDelete = async () => {
    if (await confirm(`Delete "${featureTitle(feature)}"?`, 'The doors, the gates and the rooms in it go too. You can undo this in the history of the site.', 'Delete')) {
      remove.mutate(feature.key, { onSuccess: onClose })
    }
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={featureTitle(feature)}
      footer={
        <Row style={{ justifyContent: 'space-between' }}>
          <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} busy={remove.isPending} />
          <Button label="Save" onPress={save} busy={update.isPending} testID="feature-save" />
        </Row>
      }>
      <View style={{ gap: space.md }}>
        <Muted>{[KIND_LABELS[feature.kind], sizes].filter(Boolean).join(' · ')}</Muted>
        {sides && <Muted>{`Sides: ${sides.map((s) => `${(s / 1000).toFixed(2)} m`).join(', ')}`}</Muted>}
        <Field label="Name" value={name} onChangeText={setName} placeholder={KIND_LABELS[feature.kind]} testID="feature-name" />
        <View style={{ gap: space.xs }}>
          <Text variant="label" color={c.textSoft}>
            How sure are the sizes?
          </Text>
          <ChipRow>
            {ACCURACIES.map((a) => (
              <Chip key={a} label={ACCURACY_LABELS[a]} selected={accuracy === a} onPress={() => setAccuracy(a)} />
            ))}
          </ChipRow>
          {accuracy !== 'measured' && <Muted>When you measure it with a tape, mark it Measured. Claude then trusts the sizes.</Muted>}
        </View>
        <Field label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="For example: the slab is 100 mm thick" />
        {here.length > 0 && (
          <View style={{ gap: space.xs }}>
            <SectionHeader title="Kept here" count={here.length} />
            {here.map(({ key, text, href }) =>
              href ? (
                <Pressable key={key} onPress={() => go(href)} accessibilityRole="link" accessibilityLabel={`Open ${text}`} hitSlop={6}>
                  <Text color={c.accent}>{text}</Text>
                </Pressable>
              ) : (
                <Text key={key}>{text}</Text>
              ),
            )}
          </View>
        )}
        {update.error || remove.error ? (
          <Muted role="alert" style={{ color: c.error }}>
            {(update.error ?? remove.error)?.message}
          </Muted>
        ) : null}
      </View>
    </Sheet>
  )
}
