// Small parts that the appliances, vendors and quotes screens share.
import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Chip, Field, Muted, Row, Screen, Text, type IconName } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { fonts, radius, space, useColors, type Colors } from '@/lib/theme'
import { addMonths, validDate } from './warranty'

export type Tone = 'good' | 'warn' | 'bad' | 'quiet' | 'info'

export function toneColors(c: Colors, tone: Tone): { fg: string; bg: string } {
  switch (tone) {
    case 'good':
      return { fg: c.done, bg: c.accentSoft }
    case 'warn':
      return { fg: c.today, bg: c.todaySoft }
    case 'bad':
      return { fg: c.late, bg: c.lateSoft }
    case 'info':
      return { fg: c.textSoft, bg: c.surface2 }
    default:
      return { fg: c.muted, bg: c.surface2 }
  }
}

/** A small coloured label that the person cannot press. */
export function Pill({ label, tone = 'info', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const c = useColors()
  const { fg, bg } = toneColors(c, tone)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 24, paddingHorizontal: space.sm, borderRadius: radius.pill, backgroundColor: bg }}>
      {icon && <Ionicons name={icon} size={12} color={fg} />}
      <Text variant="small" color={fg} style={{ fontFamily: fonts.medium }}>
        {label}
      </Text>
    </View>
  )
}

/** A round icon in a soft square, at the start of a card or a detail header. */
export function IconTile({ icon, size = 40 }: { icon: IconName; size?: number }) {
  const c = useColors()
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size * 0.5} color={c.accent} />
    </View>
  )
}

/** A list card that shows a selected state in the split view. */
export function ListCard({ children, onPress, selected, label, testID }: { children: ReactNode; onPress: () => void; selected?: boolean; label: string; testID?: string }) {
  const c = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-selected={selected}
      style={({ pressed }) => [
        { padding: space.md, gap: space.sm, borderRadius: radius.lg, backgroundColor: selected ? c.accentSoft : c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: selected ? c.accent : c.line },
        pressed && { opacity: 0.85 },
      ]}>
      {children}
    </Pressable>
  )
}

/** Open a tel:, mailto: or web link. Show a message when the device cannot open it. */
export async function openLink(url: string) {
  try {
    if (Platform.OS === 'web') {
      window.open(url, url.startsWith('http') ? '_blank' : '_self', 'noopener')
      return
    }
    await Linking.openURL(url)
  } catch {
    Alert.alert('Cannot open the link', `This device cannot open ${url}.`)
  }
}

/** A large button that opens a link, for example "Call" or "Manual". */
export function ActionTile({ icon, label, detail, onPress, testID }: { icon: IconName; label: string; detail?: string; onPress: () => void; testID?: string }) {
  const c = useColors()
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      role="link"
      accessibilityLabel={detail ? `${label}: ${detail}` : label}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { flexGrow: 1, flexBasis: 140, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
        (pressed || hovered) && { backgroundColor: c.surface2 },
      ]}>
      <Ionicons name={icon} size={20} color={c.accent} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" color={c.accent}>
          {label}
        </Text>
        {detail ? <Muted numberOfLines={1}>{detail}</Muted> : null}
      </View>
    </Pressable>
  )
}

/** A label and a value, in a grid of facts. */
export function Fact({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  const c = useColors()
  return (
    <View style={{ flexGrow: 1, flexBasis: 140, gap: 2 }}>
      <Text variant="small" color={c.muted}>
        {label}
      </Text>
      <Text variant="bodyStrong" color={tone ? toneColors(c, tone).fg : undefined}>
        {value}
      </Text>
    </View>
  )
}

export function Facts({ children }: { children: ReactNode }) {
  return <Row style={{ flexWrap: 'wrap', alignItems: 'flex-start', gap: space.lg }}>{children}</Row>
}

/** Notes in a soft box. */
export function NotesBox({ text }: { text: string }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" color={c.muted}>
        NOTES
      </Text>
      <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space.md }}>
        <Text>{text}</Text>
      </View>
    </View>
  )
}

/** A date field (yyyy-MM-dd) with quick chips. There is no date picker package. */
export function DateField({ label, value, onChange, quick = 'past', testID }: { label: string; value: string; onChange: (v: string) => void; quick?: 'past' | 'future'; testID?: string }) {
  const today = todayIso()
  const chips: [string, string][] =
    quick === 'past'
      ? [
          ['Today', today],
          ['Yesterday', addDays(today, -1)],
        ]
      : [
          ['1 year', addMonths(today, 12)],
          ['2 years', addMonths(today, 24)],
          ['5 years', addMonths(today, 60)],
        ]
  return (
    <View style={{ gap: space.xs }}>
      <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" keyboardType="numbers-and-punctuation" maxLength={10} error={validDate(value) ? null : 'Type the date as YYYY-MM-DD.'} testID={testID} />
      <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
        {chips.map(([text, date]) => (
          <Chip key={text} label={text} selected={value === date} onPress={() => onChange(date)} />
        ))}
        {value ? <Chip label="Clear" onPress={() => onChange('')} /> : null}
      </Row>
    </View>
  )
}

/** A list on the left and the selected item on the right. Only for the expanded layout. */
export function SplitView({ list, detail, refreshing, onRefresh, children }: { list: ReactNode; detail: ReactNode; refreshing: boolean; onRefresh: () => void; children?: ReactNode }) {
  const c = useColors()
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View style={{ width: 400, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: c.line }}>
        <Screen refreshing={refreshing} onRefresh={onRefresh}>
          {list}
        </Screen>
      </View>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, maxWidth: 820, width: '100%', gap: space.lg }}>{detail}</ScrollView>
      </View>
      {children}
    </View>
  )
}

/** A search field with a clear button. */
export function SearchField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const c = useColors()
  return (
    <View style={{ flex: 1, justifyContent: 'center' }}>
      <Field placeholder={label} value={value} onChangeText={onChange} accessibilityLabel={label} autoCapitalize="none" autoCorrect={false} style={{ paddingLeft: 36, paddingRight: value ? 40 : space.md }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: space.md }}>
        <Ionicons name="search" size={16} color={c.muted} />
      </View>
      {value ? (
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Clear the search" hitSlop={8} style={{ position: 'absolute', right: space.sm, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close-circle" size={18} color={c.muted} />
        </Pressable>
      ) : null}
    </View>
  )
}
