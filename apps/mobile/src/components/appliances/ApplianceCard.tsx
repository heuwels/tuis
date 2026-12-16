import { View } from 'react-native'
import type { Appliance } from '@/api/house'
import { Muted, Row, Text } from '@/components/ui'
import { space } from '@/lib/theme'
import { IconTile, ListCard, Pill, type Tone } from './shared'
import { mediumDate, WARRANTY_LABELS, warrantyStatus, type WarrantyStatus } from './warranty'

export const WARRANTY_TONES: Record<WarrantyStatus, Tone> = { expired: 'bad', soon: 'warn', active: 'good' }

export function WarrantyPill({ expiry }: { expiry: string | null }) {
  const status = warrantyStatus(expiry)
  if (!status) return null
  return <Pill label={WARRANTY_LABELS[status]} tone={WARRANTY_TONES[status]} icon="shield-checkmark-outline" />
}

export function ApplianceCard({ appliance: a, selected, onPress }: { appliance: Appliance; selected?: boolean; onPress: () => void }) {
  const maker = [a.brand, a.model].filter(Boolean).join(' · ')
  return (
    <ListCard onPress={onPress} selected={selected} label={a.name}>
      <Row style={{ alignItems: 'flex-start', gap: space.md }}>
        <IconTile icon="tv-outline" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {a.name}
          </Text>
          {maker ? <Muted numberOfLines={1}>{maker}</Muted> : null}
        </View>
      </Row>
      <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
        {a.location ? <Pill label={a.location} icon="location-outline" /> : null}
        <WarrantyPill expiry={a.warrantyExpiry} />
        {a.warrantyExpiry ? <Muted>{`Until ${mediumDate(a.warrantyExpiry)}`}</Muted> : null}
      </Row>
    </ListCard>
  )
}
