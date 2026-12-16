import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Vehicle } from '@/api/vehicles'
import { Muted, Row, Text } from '@/components/ui'
import { radius, space, useColors } from '@/lib/theme'
import { expiryAlerts, expiryText, km, vehicleSubtitle } from './logic'
import { ExpiryPill, Pill, useStateColors } from './parts'

export function VehicleCard({ vehicle, selected, onPress }: { vehicle: Vehicle; selected?: boolean; onPress: () => void }) {
  const c = useColors()
  const stateColors = useStateColors()
  const subtitle = vehicleSubtitle(vehicle)
  const alerts = expiryAlerts(vehicle)
  const facts = [vehicle.regoNumber ? `${vehicle.regoNumber}${vehicle.regoState ? ` (${vehicle.regoState})` : ''}` : null, vehicle.currentOdometer ? km(vehicle.currentOdometer) : null, vehicle.colour].filter(Boolean).join(' · ')
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={vehicle.name}
      aria-selected={selected}
      style={({ pressed }) => [
        { flexDirection: 'row', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: selected ? c.accentSoft : c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
        pressed && { opacity: 0.85 },
      ]}>
      <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="car-outline" size={24} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {vehicle.name}
        </Text>
        {subtitle ? <Muted numberOfLines={1}>{subtitle}</Muted> : null}
        {facts ? <Muted numberOfLines={1}>{facts}</Muted> : null}
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {alerts.map((a) => (
            <ExpiryPill key={a.label} label={a.label} date={a.date} />
          ))}
          {alerts.length === 0 && vehicle.regoExpiry ? <Pill label={`Rego · ${expiryText(vehicle.regoExpiry)}`} {...stateColors('ok')} /> : null}
        </Row>
      </View>
      <Ionicons name="chevron-forward" size={18} color={c.muted} style={{ alignSelf: 'center' }} />
    </Pressable>
  )
}
