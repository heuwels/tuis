import { useState } from 'react'
import { View } from 'react-native'
import { AU_STATES, useSaveVehicle, type Vehicle } from '@/api/vehicles'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { PlacePicker, placeOf, samePlace, type Place } from '@/components/site/PlacePicker'
import { haptics } from '@/lib/haptics'
import { space, useColors, useLayoutClass } from '@/lib/theme'
import { validateVehicle, vehicleDraft, type VehicleDraft, type VehicleErrors } from './logic'
import { DateField } from './parts'

function Pair({ children }: { children: React.ReactNode }) {
  const compact = useLayoutClass() === 'compact'
  return <View style={{ flexDirection: compact ? 'column' : 'row', gap: space.lg, alignItems: compact ? 'stretch' : 'flex-start' }}>{children}</View>
}

const Half = ({ children }: { children: React.ReactNode }) => <View style={{ flex: 1 }}>{children}</View>

/** Add a vehicle, or change one. Remount it with a new key to reset it. */
export function VehicleFormSheet({ open, vehicle, onClose, onSaved }: { open: boolean; vehicle?: Vehicle; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveVehicle()
  const [draft, setDraft] = useState<VehicleDraft>(() => vehicleDraft(vehicle))
  const [place, setPlace] = useState<Place>(() => placeOf(vehicle))
  const [errors, setErrors] = useState<VehicleErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const set = <K extends keyof VehicleDraft>(key: K) => (value: VehicleDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const submit = () => {
    const result = validateVehicle(draft)
    if ('errors' in result) {
      setErrors(result.errors)
      haptics.warn()
      return
    }
    setErrors({})
    // The server clears any field that the body leaves out, so keep the photo.
    const body = { ...result.body, imageUrl: vehicle?.imageUrl ?? null, ...(samePlace(place, placeOf(vehicle)) ? {} : place) }
    save.mutate(
      { id: vehicle?.id, body },
      {
        onSuccess: (r) => {
          haptics.success()
          onSaved?.(r.id)
          onClose()
        },
        onError: (e) => setServerError(e.message),
      },
    )
  }

  const heading = (label: string) => (
    <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase', marginTop: space.sm }}>
      {label}
    </Text>
  )

  return (
    <Sheet open={open} onClose={onClose} title={vehicle ? 'Edit vehicle' : 'New vehicle'} footer={<Button label={vehicle ? 'Save' : 'Add vehicle'} onPress={submit} busy={save.isPending} testID="save-vehicle" />}>
      <Field label="Name" value={draft.name} onChangeText={set('name')} placeholder="For example, Family car" error={errors.name} testID="vehicle-name" />
      <Pair>
        <Half>
          <Field label="Make" value={draft.make} onChangeText={set('make')} placeholder="Toyota" />
        </Half>
        <Half>
          <Field label="Model" value={draft.model} onChangeText={set('model')} placeholder="Corolla" />
        </Half>
      </Pair>
      <Row style={{ alignItems: 'flex-start' }}>
        <Half>
          <Field label="Year" value={draft.year} onChangeText={set('year')} keyboardType="number-pad" inputMode="numeric" maxLength={4} error={errors.year} />
        </Half>
        <Half>
          <Field label="Colour" value={draft.colour} onChangeText={set('colour')} placeholder="Silver" />
        </Half>
      </Row>
      <Field label="Odometer (km)" value={draft.currentOdometer} onChangeText={set('currentOdometer')} keyboardType="number-pad" inputMode="numeric" error={errors.currentOdometer} />
      <PlacePicker value={place} onChange={setPlace} />

      {heading('Registration')}
      <Field label="Rego number" value={draft.regoNumber} onChangeText={set('regoNumber')} autoCapitalize="characters" placeholder="ABC123" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          State
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {AU_STATES.map((s) => (
            <Chip key={s} label={s} selected={draft.regoState === s} onPress={() => set('regoState')(draft.regoState === s ? null : s)} />
          ))}
        </Row>
      </View>
      {vehicle?.regoCostId ? <Muted>The rego date comes from Finance, under Recurring costs.</Muted> : <DateField label="Rego expiry" value={draft.regoExpiry} onChange={set('regoExpiry')} error={errors.regoExpiry} quick={false} />}
      <Field label="VIN" value={draft.vin} onChangeText={set('vin')} autoCapitalize="characters" maxLength={17} />

      {heading('Insurance and warranty')}
      {vehicle?.insuranceCostId ? (
        <Muted>The insurer and the insurance date come from Finance, under Recurring costs.</Muted>
      ) : (
        <Pair>
          <Half>
            <Field label="Insurer" value={draft.insuranceProvider} onChangeText={set('insuranceProvider')} placeholder="RACV" />
          </Half>
          <Half>
            <DateField label="Insurance expiry" value={draft.insuranceExpiry} onChange={set('insuranceExpiry')} error={errors.insuranceExpiry} quick={false} />
          </Half>
        </Pair>
      )}
      <Pair>
        <Half>
          <DateField label="Warranty expiry" value={draft.warrantyExpiryDate} onChange={set('warrantyExpiryDate')} error={errors.warrantyExpiryDate} quick={false} />
        </Half>
        <Half>
          <Field label="Warranty limit (km)" value={draft.warrantyExpiryKm} onChangeText={set('warrantyExpiryKm')} keyboardType="number-pad" inputMode="numeric" error={errors.warrantyExpiryKm} />
        </Half>
      </Pair>

      {heading('Purchase')}
      <Pair>
        <Half>
          <DateField label="Purchase date" value={draft.purchaseDate} onChange={set('purchaseDate')} error={errors.purchaseDate} quick={false} />
        </Half>
        <Half>
          <Field label="Price ($)" value={draft.purchasePrice} onChangeText={set('purchasePrice')} keyboardType="decimal-pad" inputMode="decimal" error={errors.purchasePrice} />
        </Half>
      </Pair>
      <Field label="Notes" value={draft.notes} onChangeText={set('notes')} multiline />
      {serverError && (
        <Text color={c.error} role="alert">
          {serverError}
        </Text>
      )}
    </Sheet>
  )
}
