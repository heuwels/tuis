import { useState } from 'react'
import { View } from 'react-native'
import { useSaveAppliance, type Appliance, type ApplianceWriteRequest } from '@/api/house'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { PlacePicker, placeOf, samePlace, type Place } from '@/components/site/PlacePicker'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { DateField } from './shared'
import { APPLIANCE_LOCATIONS, validDate, validUrl } from './warranty'

interface Draft {
  name: string
  location: string
  brand: string
  model: string
  purchaseDate: string
  warrantyExpiry: string
  manualUrl: string
  warrantyDocUrl: string
  notes: string
}

function fromAppliance(a?: Appliance): Draft {
  return {
    name: a?.name ?? '',
    location: a?.location ?? '',
    brand: a?.brand ?? '',
    model: a?.model ?? '',
    purchaseDate: a?.purchaseDate ?? '',
    warrantyExpiry: a?.warrantyExpiry ?? '',
    manualUrl: a?.manualUrl ?? '',
    warrantyDocUrl: a?.warrantyDocUrl ?? '',
    notes: a?.notes ?? '',
  }
}

/** The form to add or change an appliance. Remount it with a new key to reset it. */
export function ApplianceFormSheet({ open, appliance, onClose, onSaved }: { open: boolean; appliance?: Appliance; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveAppliance()
  const [draft, setDraft] = useState<Draft>(() => fromAppliance(appliance))
  const [place, setPlace] = useState<Place>(() => placeOf(appliance))
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = () => {
    if (!draft.name.trim()) return setError('Type a name for the appliance.')
    if (!validDate(draft.purchaseDate) || !validDate(draft.warrantyExpiry)) return setError('Type each date as YYYY-MM-DD.')
    if (!validUrl(draft.manualUrl) || !validUrl(draft.warrantyDocUrl)) return setError('Each link must start with https://.')
    const body: ApplianceWriteRequest = {
      name: draft.name.trim(),
      location: draft.location || null,
      brand: draft.brand.trim() || null,
      model: draft.model.trim() || null,
      purchaseDate: draft.purchaseDate.trim() || null,
      warrantyExpiry: draft.warrantyExpiry.trim() || null,
      manualUrl: draft.manualUrl.trim() || null,
      warrantyDocUrl: draft.warrantyDocUrl.trim() || null,
      notes: draft.notes.trim() || null,
      ...(samePlace(place, placeOf(appliance)) ? {} : place),
    }
    save.mutate(
      { id: appliance?.id, body },
      {
        onSuccess: (r) => {
          haptics.success()
          onSaved?.(r.id)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={appliance ? 'Edit appliance' : 'New appliance'}
      footer={<Button label={appliance ? 'Save' : 'Add appliance'} onPress={submit} busy={save.isPending} testID="save-appliance" />}>
      <Field label="Name" value={draft.name} onChangeText={(v) => set('name', v)} placeholder="For example, Dishwasher" testID="appliance-name" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Location
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {APPLIANCE_LOCATIONS.map((loc) => (
            <Chip key={loc} label={loc} selected={draft.location === loc} onPress={() => set('location', draft.location === loc ? '' : loc)} />
          ))}
        </Row>
      </View>
      <PlacePicker value={place} onChange={setPlace} />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Brand" value={draft.brand} onChangeText={(v) => set('brand', v)} placeholder="For example, Bosch" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Model" value={draft.model} onChangeText={(v) => set('model', v)} placeholder="Model number" autoCapitalize="characters" />
        </View>
      </Row>
      <DateField label="Purchase date" value={draft.purchaseDate} onChange={(v) => set('purchaseDate', v)} quick="past" />
      <DateField label="Warranty expiry" value={draft.warrantyExpiry} onChange={(v) => set('warrantyExpiry', v)} quick="future" testID="appliance-warranty" />
      {/* Documents took the place of the links. A link that exists can still change. */}
      {appliance?.manualUrl ? <Field label="Manual link" value={draft.manualUrl} onChangeText={(v) => set('manualUrl', v)} placeholder="https://" autoCapitalize="none" keyboardType="url" /> : null}
      {appliance?.warrantyDocUrl ? <Field label="Warranty document link" value={draft.warrantyDocUrl} onChangeText={(v) => set('warrantyDocUrl', v)} placeholder="https://" autoCapitalize="none" keyboardType="url" /> : null}
      {!appliance ? <Muted>Add the manual, the warranty and the receipt after you save the appliance.</Muted> : null}
      <Field label="Notes" value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
      {error && (
        <Muted style={{ color: c.error }} role="alert">
          {error}
        </Muted>
      )}
    </Sheet>
  )
}
