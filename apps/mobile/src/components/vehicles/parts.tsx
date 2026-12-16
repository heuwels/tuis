// Small building blocks that the vehicle screens share.
import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { Pressable, View } from 'react-native'
import { Checkbox, Chip, Field, Row, Text, type IconName } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { fonts, radius, space, useColors } from '@/lib/theme'
import { expiryState, expiryText, type ExpiryState } from './logic'

export function useStateColors() {
  const c = useColors()
  return (state: ExpiryState) =>
    state === 'expired' ? { fg: c.late, bg: c.lateSoft } : state === 'soon' ? { fg: c.today, bg: c.todaySoft } : { fg: c.accent, bg: c.accentSoft }
}

/** A small coloured label, for example "Rego due in 12 days". */
export function Pill({ label, fg, bg, icon }: { label: string; fg: string; bg: string; icon?: IconName }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: bg, alignSelf: 'flex-start' }}>
      {icon && <Ionicons name={icon} size={12} color={fg} />}
      <Text variant="small" color={fg} style={{ fontFamily: fonts.medium }}>
        {label}
      </Text>
    </View>
  )
}

/** An expiry date with a colour for its state. */
export function ExpiryPill({ label, date, today = todayIso() }: { label: string; date: string; today?: string }) {
  const colors = useStateColors()
  const state = expiryState(date, today)
  const { fg, bg } = colors(state)
  return <Pill label={`${label} · ${expiryText(date, today)}`} fg={fg} bg={bg} icon={state === 'ok' ? undefined : 'warning-outline'} />
}

/** A figure with a label, for the summary and cost grids. */
export function StatTile({ label, value, detail, color }: { label: string; value: string; detail?: string; color?: string }) {
  const c = useColors()
  return (
    <View style={{ flexGrow: 1, flexBasis: 140, padding: space.md, borderRadius: radius.md, backgroundColor: c.surface2, gap: 2 }}>
      <Text variant="small" color={c.muted}>
        {label}
      </Text>
      <Text variant="heading" color={color}>
        {value}
      </Text>
      {detail ? (
        <Text variant="small" color={c.muted}>
          {detail}
        </Text>
      ) : null}
    </View>
  )
}

export function StatGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>
}

/** A label on the left and a value on the right. */
export function InfoRow({ label, value, right }: { label: string; value?: string | null; right?: ReactNode }) {
  const c = useColors()
  if (!value && !right) return null
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 6, gap: space.md }}>
      <Text variant="small" color={c.muted} style={{ paddingTop: 2 }}>
        {label}
      </Text>
      {right ?? (
        <Text style={{ flex: 1, textAlign: 'right' }} selectable>
          {value}
        </Text>
      )}
    </Row>
  )
}

/** A checkbox with its label. The whole row is a target. */
export function CheckRow({ label, checked, onChange, testID }: { label: string; checked: boolean; onChange: (value: boolean) => void; testID?: string }) {
  return (
    <Pressable onPress={() => onChange(!checked)} testID={testID} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.md }} accessible={false}>
      <Checkbox checked={checked} onPress={() => onChange(!checked)} label={label} />
      <Text>{label}</Text>
    </Pressable>
  )
}

/** A date field (YYYY-MM-DD) with quick chips. */
export function DateField({ label, value, onChange, error, quick = true, optional = false, testID }: { label: string; value: string; onChange: (value: string) => void; error?: string; quick?: boolean; optional?: boolean; testID?: string }) {
  const today = todayIso()
  return (
    <View style={{ gap: space.xs }}>
      <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" keyboardType="numbers-and-punctuation" maxLength={10} error={error} testID={testID} />
      {quick && (
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
          <Chip label="Yesterday" selected={value === addDays(today, -1)} onPress={() => onChange(addDays(today, -1))} />
          {optional && value ? <Chip label="Clear" icon="close" onPress={() => onChange('')} /> : null}
        </Row>
      )}
    </View>
  )
}

/** A large number field for quick entry at the pump. */
export function BigNumberField({ label, unit, value, onChange, error, decimal = true, testID, autoFocus }: { label: string; unit: string; value: string; onChange: (value: string) => void; error?: string; decimal?: boolean; testID?: string; autoFocus?: boolean }) {
  const c = useColors()
  return (
    <View style={{ flexGrow: 1, flexBasis: 140 }}>
      <Field
        label={`${label} (${unit})`}
        value={value}
        onChangeText={onChange}
        keyboardType={decimal ? 'decimal-pad' : 'number-pad'}
        inputMode={decimal ? 'decimal' : 'numeric'}
        placeholder="0"
        error={error}
        testID={testID}
        autoFocus={autoFocus}
        selectTextOnFocus
        style={{ minHeight: 64, fontSize: 28, fontFamily: fonts.semibold, color: c.text }}
      />
    </View>
  )
}
