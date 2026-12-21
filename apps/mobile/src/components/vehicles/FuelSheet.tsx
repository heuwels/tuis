import { useState } from 'react'
import { View } from 'react-native'
import { useAddFuel, type FuelLog } from '@/api/vehicles'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { blankFuel, draftPricePerLitre, km, lastFill, parseNumber, perLitre, recentStations, validateFuel, type FuelDraft, type FuelErrors } from './logic'
import { BigNumberField, CheckRow, DateField } from './parts'

/** The form to add a fill-up. It puts the big number fields first, so it is quick to use at the pump. */
export function FuelSheet({ open, vehicleId, logs, onClose }: { open: boolean; vehicleId: number; logs: FuelLog[]; onClose: () => void }) {
  const c = useColors()
  const add = useAddFuel(vehicleId)
  const [draft, setDraft] = useState<FuelDraft>(() => blankFuel())
  const [errors, setErrors] = useState<FuelErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const set = <K extends keyof FuelDraft>(key: K, value: FuelDraft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const last = lastFill(logs)
  const stations = recentStations(logs)
  const price = draftPricePerLitre(draft)
  const odometer = parseNumber(draft.odometer)
  const distance = last && odometer ? odometer - last.odometer : null

  const submit = () => {
    const result = validateFuel(draft)
    if ('errors' in result) {
      setErrors(result.errors)
      haptics.warn()
      return
    }
    setErrors({})
    add.mutate(result.body, {
      onSuccess: () => {
        haptics.success()
        onClose()
      },
      onError: (e) => setServerError(e.message),
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add fuel" footer={<Button label="Save fuel" icon="checkmark" onPress={submit} busy={add.isPending} testID="save-fuel" />}>
      <Row style={{ flexWrap: 'wrap', alignItems: 'flex-start' }} gap={space.md}>
        <BigNumberField label="Litres" unit="L" value={draft.litres} onChange={(v) => set('litres', v)} error={errors.litres} testID="fuel-litres" autoFocus />
        <BigNumberField label="Total cost" unit="$" value={draft.costTotal} onChange={(v) => set('costTotal', v)} error={errors.costTotal} testID="fuel-cost" />
      </Row>
      <Muted accessibilityLiveRegion="polite">{price !== null ? `Price ${perLitre(price)}` : 'Type the litres and the cost to see the price per litre.'}</Muted>
      <View style={{ gap: space.xs }}>
        <BigNumberField label="Odometer" unit="km" value={draft.odometer} onChange={(v) => set('odometer', v)} error={errors.odometer} decimal={false} testID="fuel-odometer" />
        {last && (
          <Text variant="small" color={distance !== null && distance <= 0 ? c.late : c.muted}>
            {distance !== null && distance > 0
              ? `${km(distance)} since the last fill (${km(last.odometer)}).`
              : distance !== null
                ? `This is not more than the last fill (${km(last.odometer)}).`
                : `Last fill: ${km(last.odometer)}.`}
          </Text>
        )}
      </View>
      <CheckRow label="Full tank" checked={draft.isFullTank} onChange={(v) => set('isFullTank', v)} testID="fuel-full" />
      {!draft.isFullTank && <Muted>A part fill does not count toward the fuel economy.</Muted>}
      <DateField label="Date" value={draft.date} onChange={(v) => set('date', v)} error={errors.date} />
      <View style={{ gap: space.xs }}>
        <Field label="Station" value={draft.station} onChangeText={(v) => set('station', v)} placeholder="For example, Shell Heidelberg" />
        {stations.length > 0 && (
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {stations.map((s) => (
              <Chip key={s} label={s} selected={draft.station === s} onPress={() => set('station', s)} />
            ))}
          </Row>
        )}
      </View>
      <Field label="Notes" value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
      {serverError && (
        <Text color={c.error} role="alert">
          {serverError}
        </Text>
      )}
    </Sheet>
  )
}
