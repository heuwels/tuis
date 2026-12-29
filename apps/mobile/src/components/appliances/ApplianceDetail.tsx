import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'
import { houseKeys, useAppliance, useDeleteAppliance, useVendors } from '@/api/house'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Divider, ErrorState, Loading, Muted, Row, SectionHeader, Text } from '@/components/ui'
import { FileSection } from '@/components/files/FileSection'
import { placeOf, usePlaceName } from '@/components/site/PlacePicker'
import { totalCost } from '@/components/vendors/contact'
import { money } from '@/components/quotes/money'
import { relativeDay } from '@/lib/dates'
import { radius, space, useColors } from '@/lib/theme'
import { useHouseholdId } from '@/lib/identity'
import { WARRANTY_TONES, WarrantyPill } from './ApplianceCard'
import { ApplianceFormSheet } from './ApplianceForm'
import { LinkChoresSheet } from './LinkChoresSheet'
import { ActionTile, Fact, Facts, IconTile, NotesBox, openLink, Pill, toneColors } from './shared'
import { longDate, mediumDate, WARRANTY_LABELS, warrantyDistance, warrantyStatus } from './warranty'
import { KEEP_MAIN } from '@/lib/nav'

export function ApplianceDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const c = useColors()
  const router = useRouter()
  const hid = useHouseholdId()
  const appliance = useAppliance(id)
  const vendors = useVendors()
  const remove = useDeleteAppliance()
  const [editing, setEditing] = useState(false)
  const [linking, setLinking] = useState(false)
  const place = usePlaceName(placeOf(appliance.data))

  if (appliance.isPending) return <Loading />
  if (appliance.isError) return <ErrorState error={appliance.error} onRetry={() => appliance.refetch()} />
  const a = appliance.data
  const maker = [a.brand, a.model].filter(Boolean).join(' · ')
  const status = warrantyStatus(a.warrantyExpiry)
  const tone = status ? toneColors(c, WARRANTY_TONES[status]) : null
  const vendorName = (vid: number | null) => (vid ? vendors.data?.find((v) => v.id === vid)?.name : undefined)
  const spent = totalCost(a.serviceHistory)

  const onDelete = async () => {
    const linked = a.tasks.length ? ` Its ${a.tasks.length} linked ${a.tasks.length === 1 ? 'chore stays' : 'chores stay'}, with no appliance.` : ''
    const docs = a.files?.length ? ' This also deletes its documents.' : ''
    if (await confirm(`Delete "${a.name}"?`, `You cannot undo this.${docs}${linked}`, 'Delete')) remove.mutate(a.id, { onSuccess: onDeleted })
  }

  return (
    <View style={{ gap: space.lg }}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="tv-outline" size={52} />
        <View style={{ flex: 1, gap: space.xs }}>
          <Text variant="title" accessibilityRole="header">
            {a.name}
          </Text>
          {maker ? <Muted variant="body">{maker}</Muted> : null}
          <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
            {a.location ? <Pill label={a.location} icon="location-outline" /> : null}
            <WarrantyPill expiry={a.warrantyExpiry} />
          </Row>
        </View>
      </Row>

      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setEditing(true)} testID="edit-appliance" />
        <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} busy={remove.isPending} testID="delete-appliance" />
      </Row>

      {status && tone && a.warrantyExpiry ? (
        <View style={{ backgroundColor: tone.bg, borderRadius: radius.lg, padding: space.lg, gap: 2 }} accessibilityRole="summary">
          <Row>
            <Ionicons name={status === 'expired' ? 'shield-outline' : 'shield-checkmark'} size={20} color={tone.fg} />
            <Text variant="bodyStrong" color={tone.fg}>
              {WARRANTY_LABELS[status]}
            </Text>
          </Row>
          <Text color={tone.fg}>{`${warrantyDistance(a.warrantyExpiry)} · ${longDate(a.warrantyExpiry)}`}</Text>
        </View>
      ) : (
        <Muted>No warranty date.</Muted>
      )}

      <Facts>
        <Fact label="Purchase date" value={a.purchaseDate ? longDate(a.purchaseDate) : 'Not known'} />
        <Fact label="Warranty expiry" value={a.warrantyExpiry ? longDate(a.warrantyExpiry) : 'None'} tone={status ? WARRANTY_TONES[status] : undefined} />
        {place ? <Fact label="On the site plan" value={place} /> : null}
      </Facts>

      {/* Links from before Tuis kept the documents. */}
      {(a.manualUrl || a.warrantyDocUrl) && (
        <Row style={{ flexWrap: 'wrap', alignItems: 'stretch' }}>
          {a.manualUrl ? <ActionTile icon="document-text-outline" label="Manual" detail="Open the link" onPress={() => openLink(a.manualUrl!)} testID="open-manual" /> : null}
          {a.warrantyDocUrl ? <ActionTile icon="shield-checkmark-outline" label="Warranty" detail="Open the link" onPress={() => openLink(a.warrantyDocUrl!)} testID="open-warranty" /> : null}
        </Row>
      )}

      {a.files ? <FileSection files={a.files} record={`/api/households/${hid}/appliances/${a.id}`} refresh={houseKeys.appliance(hid, a.id)} /> : null}

      {a.notes ? <NotesBox text={a.notes} /> : null}

      <View style={{ gap: space.sm }}>
        <SectionHeader title="Linked chores" count={a.tasks.length} action={<Button label="Link chores" kind="ghost" icon="link-outline" onPress={() => setLinking(true)} testID="link-chores" />} />
        {a.tasks.length === 0 ? (
          <Muted>No chores use this appliance.</Muted>
        ) : (
          <Card style={{ padding: 0, gap: 0 }}>
            {a.tasks.map((t, i) => (
              <View key={t.id}>
                {i > 0 && <Divider />}
                <Row style={{ padding: space.md, justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Text variant="bodyStrong">{t.name}</Text>
                    <Muted>{t.frequency}</Muted>
                  </View>
                  {t.nextDue ? <Muted>{relativeDay(t.nextDue)}</Muted> : null}
                </Row>
              </View>
            ))}
          </Card>
        )}
      </View>

      <View style={{ gap: space.sm }}>
        <SectionHeader title="Service history" count={a.serviceHistory.length} action={spent > 0 ? <Pill label={`Total ${money(spent, true)}`} tone="good" /> : undefined} />
        {a.serviceHistory.length === 0 ? (
          <Muted>No service yet. When you complete a linked chore, it shows here.</Muted>
        ) : (
          <Card style={{ padding: 0, gap: 0 }}>
            {a.serviceHistory.map((s, i) => {
              const who = vendorName(s.vendorId)
              return (
                <View key={`${s.id}-${s.completedAt}`}>
                  {i > 0 && <Divider />}
                  <Row style={{ padding: space.md, justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text variant="bodyStrong">{s.taskName}</Text>
                      <Muted>{mediumDate(s.completedAt)}</Muted>
                      {who ? (
                        <Pressable onPress={() => router.push(`/vendors/${s.vendorId}` as Href, KEEP_MAIN)} accessibilityRole="link" accessibilityLabel={`Open ${who}`} hitSlop={6}>
                          <Text variant="small" color={c.accent}>
                            {who}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                    {s.cost ? <Pill label={s.cost} tone="good" /> : null}
                  </Row>
                </View>
              )
            })}
          </Card>
        )}
      </View>

      <LinkChoresSheet key={linking ? 'link' : 'unlinked'} open={linking} appliance={a} onClose={() => setLinking(false)} />
      <ApplianceFormSheet key={editing ? 'edit' : 'closed'} open={editing} appliance={a} onClose={() => setEditing(false)} />
    </View>
  )
}
