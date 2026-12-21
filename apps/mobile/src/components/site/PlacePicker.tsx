import { View } from 'react-native'
import { useState } from 'react'
import { useSite, useSites } from '@/api/sites'
import { Chip, ChipRow, Muted, Text } from '@/components/ui'
import { PLACE_KINDS, featureTitle } from '@/lib/site/labels'
import { space, useColors } from '@/lib/theme'

/** Where a thing is on the site plan. Both are null when it has no place. */
export interface Place {
  siteId: number | null
  featureKey: string | null
}

export function placeOf(thing?: Partial<Place>): Place {
  return { siteId: thing?.siteId ?? null, featureKey: thing?.featureKey ?? null }
}

export const samePlace = (a: Place, b: Place) => a.siteId === b.siteId && a.featureKey === b.featureKey

/** The name of a place, for example "Kitchen". Null while it loads, or when the feature is gone. */
export function usePlaceName(place: Place): string | null {
  const site = useSite(place.featureKey ? place.siteId : null)
  const feature = site.data?.features.find((f) => f.key === place.featureKey)
  return feature ? featureTitle(feature) : null
}

/** Choose a room, a building or a part of the ground on the site plan. */
export function PlacePicker({ value, onChange, label = 'Place on the site plan' }: { value: Place; onChange: (place: Place) => void; label?: string }) {
  const c = useColors()
  const sites = useSites()
  const list = sites.data ?? []
  const [picked, setPicked] = useState<number | null>(value.siteId)
  const siteId = picked ?? list[0]?.id ?? null
  const site = useSite(siteId)
  const places = (site.data?.features ?? []).filter((f) => PLACE_KINDS.includes(f.kind)).sort((a, b) => featureTitle(a).localeCompare(featureTitle(b)))
  const here = value.siteId === siteId ? value.featureKey : null

  return (
    <View style={{ gap: space.xs }} role="group" aria-label={label} testID="place-picker">
      <Text variant="label" color={c.textSoft}>
        {label}
      </Text>
      {list.length > 1 && (
        <ChipRow>
          {list.map((s) => (
            <Chip key={s.id} label={s.name} selected={s.id === siteId} onPress={() => setPicked(s.id)} />
          ))}
        </ChipRow>
      )}
      {places.length === 0 ? (
        <Muted>{sites.isPending || (siteId && site.isPending) ? 'Loading the site plan' : 'Add a site plan with rooms or buildings to choose a place.'}</Muted>
      ) : (
        <ChipRow>
          <Chip label="No place" selected={!value.featureKey} onPress={() => onChange({ siteId: null, featureKey: null })} />
          {places.map((f) => (
            <Chip key={f.key} label={featureTitle(f)} selected={here === f.key} onPress={() => onChange({ siteId, featureKey: f.key })} />
          ))}
        </ChipRow>
      )}
    </View>
  )
}
