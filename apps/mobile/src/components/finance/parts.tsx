import { Ionicons } from '@expo/vector-icons'
import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { Button, Chip, Field, Muted, Row, Text, type IconName } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { fonts, radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { confirm } from '@/components/chores/ChoreSheets'

// Small parts that the finance screens share.

/** A date field with quick chips. The value is YYYY-MM-DD text. */
export function DateField({ label, value, onChange, error, testID }: { label: string; value: string; onChange: (v: string) => void; error?: string | null; testID?: string }) {
  const today = todayIso()
  return (
    <View style={{ gap: space.xs }}>
      <Field label={label} value={value} onChangeText={onChange} placeholder="YYYY-MM-DD" autoCapitalize="none" autoCorrect={false} maxLength={10} error={error} testID={testID} />
      <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
        <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Yesterday" selected={value === addDays(today, -1)} onPress={() => onChange(addDays(today, -1))} />
        <Chip label="1st of month" selected={value === `${today.slice(0, 7)}-01`} onPress={() => onChange(`${today.slice(0, 7)}-01`)} />
      </Row>
    </View>
  )
}

/** An amount field with a number keyboard. */
export function AmountField({ label, value, onChange, error, placeholder = '0.00', testID }: { label: string; value: string; onChange: (v: string) => void; error?: string | null; placeholder?: string; testID?: string }) {
  return <Field label={label} value={value} onChangeText={onChange} keyboardType="decimal-pad" inputMode="decimal" placeholder={placeholder} error={error} testID={testID} />
}

/** Two or three fields side by side on a large screen, and one above the other on a phone. */
export function FieldRow({ children }: { children: ReactNode }) {
  const layout = useLayoutClass()
  if (layout === 'compact') return <View style={{ gap: space.lg }}>{children}</View>
  return (
    <Row gap={space.md} style={{ alignItems: 'flex-start' }}>
      {Array.isArray(children) ? children.map((child, i) => <View key={i} style={{ flex: 1 }}>{child}</View>) : <View style={{ flex: 1 }}>{children}</View>}
    </Row>
  )
}

/** The footer of a form sheet: save, and delete when the record exists. */
export function SheetFooter({ saveLabel, onSave, busy, onDelete, deleteTitle, testID }: { saveLabel: string; onSave: () => void; busy?: boolean; onDelete?: () => void; deleteTitle?: string; testID?: string }) {
  return (
    <Row>
      {onDelete && (
        <Button
          label="Delete"
          kind="ghost"
          icon="trash-outline"
          onPress={async () => {
            if (await confirm(deleteTitle ?? 'Delete this record?', 'You cannot undo this.', 'Delete')) onDelete()
          }}
        />
      )}
      <Button label={saveLabel} onPress={onSave} busy={busy} style={{ flex: 1 }} testID={testID} />
    </Row>
  )
}

export function FormError({ message }: { message: string | null }) {
  const c = useColors()
  if (!message) return null
  return (
    <Text variant="small" color={c.error} role="alert">
      {message}
    </Text>
  )
}

/** A number with a label, for the top of a screen. */
export function Metric({ label, value, detail, tone, testID }: { label: string; value: string; detail?: string; tone?: string; testID?: string }) {
  const c = useColors()
  return (
    <View testID={testID} style={{ flexGrow: 1, flexBasis: 150, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, padding: space.md, gap: 2 }}>
      <Muted>{label}</Muted>
      <Text variant="heading" color={tone ?? c.text} style={{ fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      {detail ? <Muted>{detail}</Muted> : null}
    </View>
  )
}

export function MetricGrid({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>
}

/** A titled card section with an icon and an action, for each kind of record. */
export function Section({ title, icon, count, action, children }: { title: string; icon: IconName; count?: number; action?: ReactNode; children: ReactNode }) {
  const c = useColors()
  return (
    <View style={{ gap: space.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={space.sm}>
          <Ionicons name={icon} size={18} color={c.accent} />
          <Text variant="bodyStrong" role="heading" aria-level={2}>
            {title}
          </Text>
          {count !== undefined && <Muted>{`· ${count}`}</Muted>}
        </Row>
        {action}
      </Row>
      {children}
    </View>
  )
}

// ---------------------------------------------------------------- Ledger

export interface Column<T> {
  label: string
  value: (row: T) => string
  flex?: number
  align?: 'left' | 'right'
  /** The colour of the column text and its total. */
  tone?: string
  strong?: boolean
}

interface LedgerProps<T> {
  rows: T[]
  columns: Column<T>[]
  /** How a row shows on a phone. */
  compact: (row: T) => { title: string; detail: string; amount: string; amountColor?: string }
  /** The accessible name of a row. */
  label: (row: T) => string
  onPress?: (row: T) => void
  /** The text of the totals row, one for each column. Use '' for an empty cell. */
  totals?: string[]
  /** On a phone, show this many rows, then a button for the rest. */
  pageSize?: number
  testID?: string
}

/**
 * A list of money records. It is a table with a header and a totals row on a
 * tablet or a desktop, and a list of two-line rows on a phone.
 */
export function Ledger<T extends { id: number }>({ rows, columns, compact, label, onPress, totals, pageSize = 12, testID }: LedgerProps<T>) {
  const c = useColors()
  const layout = useLayoutClass()
  const [all, setAll] = useState(false)
  const wide = layout !== 'compact'
  const shown = all ? rows : rows.slice(0, pageSize)
  const frame = { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, overflow: 'hidden' as const }
  const cell = (col: Column<T>) => ({ flex: col.flex ?? 1, textAlign: col.align ?? 'left' }) as const

  const line = (row: T, i: number) => {
    const content = wide ? (
      <Row gap={space.sm} style={{ paddingHorizontal: space.md, paddingVertical: space.md }}>
        {columns.map((col) => (
          <Text key={col.label} variant={col.strong ? 'bodyStrong' : 'body'} color={col.tone} numberOfLines={1} style={[cell(col), { fontVariant: ['tabular-nums'] }]}>
            {col.value(row)}
          </Text>
        ))}
        {onPress && <Ionicons name="chevron-forward" size={16} color={c.muted} />}
      </Row>
    ) : (
      (() => {
        const v = compact(row)
        return (
          <Row gap={space.sm} style={{ paddingHorizontal: space.md, paddingVertical: space.md, minHeight: 56 }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {v.title}
              </Text>
              <Muted numberOfLines={1}>{v.detail}</Muted>
            </View>
            <Text variant="bodyStrong" color={v.amountColor} style={{ fontVariant: ['tabular-nums'] }}>
              {v.amount}
            </Text>
            {onPress && <Ionicons name="chevron-forward" size={16} color={c.muted} />}
          </Row>
        )
      })()
    )
    const border = i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : undefined
    if (!onPress) return <View key={row.id} style={border}>{content}</View>
    return (
      <Pressable
        key={row.id}
        onPress={() => onPress(row)}
        role="button"
        accessibilityLabel={label(row)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [border, (pressed || hovered) && { backgroundColor: c.surface2 }]}>
        {content}
      </Pressable>
    )
  }

  return (
    <View style={{ gap: space.sm }} testID={testID}>
      <View style={frame}>
        {wide && (
          <Row gap={space.sm} style={{ paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: c.surface2 }}>
            {columns.map((col) => (
              <Text key={col.label} variant="label" color={c.muted} style={[cell(col), { textTransform: 'uppercase' }]}>
                {col.label}
              </Text>
            ))}
            {onPress && <View style={{ width: 16 }} />}
          </Row>
        )}
        {shown.map(line)}
        {wide && totals && (
          <Row gap={space.sm} style={{ paddingHorizontal: space.md, paddingVertical: space.sm, backgroundColor: c.surface2 }}>
            {columns.map((col, i) => (
              <Text key={col.label} variant="small" color={col.tone ?? c.text} style={[cell(col), { fontFamily: fonts.semibold, fontVariant: ['tabular-nums'] }]}>
                {totals[i] ?? ''}
              </Text>
            ))}
            {onPress && <View style={{ width: 16 }} />}
          </Row>
        )}
      </View>
      {rows.length > shown.length && <Button label={`Show all ${rows.length}`} kind="ghost" onPress={() => setAll(true)} />}
    </View>
  )
}

/** A thin bar in two parts, for the equity split. */
export function SplitBar({ share, left, right, label }: { share: number; left: string; right: string; label: string }) {
  const pct = Math.max(0, Math.min(1, share)) * 100
  return (
    <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden' }} role="img" accessibilityLabel={label}>
      <View style={{ width: `${pct}%`, backgroundColor: left }} />
      <View style={{ flex: 1, backgroundColor: right }} />
    </View>
  )
}

export function Dot({ color }: { color: string }) {
  return <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
}
