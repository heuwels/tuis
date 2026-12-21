import { View } from 'react-native'
import { Chip, Field, Muted, Row, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { draftPricePerLitre, km, parseNumber, perLitre, type FuelDraft, type FuelErrors } from './logic'
import { BigNumberField, CheckRow, DateField } from './parts'

export type SetFuel = <K extends keyof FuelDraft>(key: K, value: FuelDraft[K]) => void

/** The fields of a fill-up. The fuel sheet and the Quick refuel screen share them. */
export function FuelFields({ draft, set, errors, last, stations, autoFocus = false }: { draft: FuelDraft; set: SetFuel; errors: FuelErrors; last: number | null; stations: string[]; autoFocus?: boolean }) {
  const c = useColors()
  const price = draftPricePerLitre(draft)
  const odometer = parseNumber(draft.odometer)
  const distance = last && odometer ? odometer - last : null
  return (
    <>
      <Row style={{ flexWrap: 'wrap', alignItems: 'flex-start' }} gap={space.md}>
        <BigNumberField label="Litres" unit="L" value={draft.litres} onChange={(v) => set('litres', v)} error={errors.litres} testID="fuel-litres" autoFocus={autoFocus} />
        <BigNumberField label="Total cost" unit="$" value={draft.costTotal} onChange={(v) => set('costTotal', v)} error={errors.costTotal} testID="fuel-cost" />
      </Row>
      <Muted accessibilityLiveRegion="polite">{price !== null ? `Price ${perLitre(price)}` : 'Type the litres and the cost to see the price per litre.'}</Muted>
      <View style={{ gap: space.xs }}>
        <Row>
          <BigNumberField label="Odometer" unit="km" value={draft.odometer} onChange={(v) => set('odometer', v)} error={errors.odometer} decimal={false} testID="fuel-odometer" />
        </Row>
        {last ? (
          <Text variant="small" color={distance !== null && distance <= 0 ? c.late : c.muted}>
            {distance !== null && distance > 0 ? `${km(distance)} since the last fill (${km(last)}).` : distance !== null ? `This is not more than the last fill (${km(last)}).` : `Last fill: ${km(last)}.`}
          </Text>
        ) : null}
      </View>
      <CheckRow label="Full tank" checked={draft.isFullTank} onChange={(v) => set('isFullTank', v)} testID="fuel-full" />
      {!draft.isFullTank && <Muted>Tuis adds these litres to the next full tank to work out the fuel economy.</Muted>}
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
    </>
  )
}
