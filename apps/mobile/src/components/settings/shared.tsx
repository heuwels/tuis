import { Ionicons } from '@expo/vector-icons'
import type { ReactNode } from 'react'
import { Alert, Platform, Pressable, Text as RNText, View } from 'react-native'
import { ApiError } from '@/api/http'
import { Card, Row, Text, type IconName } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { PERSON_COLOURS } from './logic'
import { fonts, personColor, radius, space, useColors } from '@/lib/theme'

/** A colour of a person as a CSS colour. See personColor in src/lib/theme.ts. */
export const personColour = (color: string | null | undefined): string => personColor(color)

export function colourLabel(hex: string): string {
  return PERSON_COLOURS.find((c) => c.hex === hex)?.label ?? 'Custom'
}

/** A round badge with the first letter of the name in the colour of the person. */
export function PersonBadge({ name, color, size = 36 }: { name: string; color: string | null | undefined; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: personColour(color), alignItems: 'center', justifyContent: 'center' }} accessibilityElementsHidden importantForAccessibility="no">
      <RNText style={{ color: '#ffffff', fontFamily: fonts.semibold, fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</RNText>
    </View>
  )
}

/** The 8 colours as round buttons. */
export function ColourPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" color={c.textSoft}>
        Colour
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} role="radiogroup" aria-label="Colour">
        {PERSON_COLOURS.map(({ hex, label }) => {
          const selected = value === hex
          return (
            <Pressable
              key={hex}
              onPress={() => onChange(hex)}
              role="radio"
              aria-checked={selected}
              aria-label={label}
              hitSlop={4}
              style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: selected ? c.text : 'transparent' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: hex, alignItems: 'center', justifyContent: 'center' }}>{selected && <Ionicons name="checkmark" size={18} color="#ffffff" />}</View>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

/** A group of choices where one is selected, for example light, dark or system. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; icon?: IconName }[]; onChange: (value: T) => void }) {
  const c = useColors()
  return (
    <View role="radiogroup" aria-label={label} style={{ flexDirection: 'row', backgroundColor: c.surface2, borderRadius: radius.md, padding: 4, gap: 4 }}>
      {options.map((o) => {
        const selected = o.value === value
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            role="radio"
            aria-checked={selected}
            aria-label={o.label}
            style={{ flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, backgroundColor: selected ? c.surface : 'transparent' }}>
            {o.icon && <Ionicons name={o.icon} size={16} color={selected ? c.text : c.muted} />}
            <Text variant="small" color={selected ? c.text : c.muted} style={{ fontFamily: fonts.medium }}>
              {o.label}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The heading of a settings section with an optional action on the right. */
export function SectionTitle({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="heading" role="heading" aria-level={2} style={{ flex: 1 }}>
          {title}
        </Text>
        {action}
      </Row>
      {body ? <Text variant="small" color={c.muted}>{body}</Text> : null}
    </View>
  )
}

/** A message in a card, for example when a feature needs a browser session. */
export function Notice({ icon = 'information-circle-outline', title, body, tone = 'info', children }: { icon?: IconName; title?: string; body: string; tone?: 'info' | 'success' | 'error'; children?: ReactNode }) {
  const c = useColors()
  const colour = tone === 'error' ? c.error : tone === 'success' ? c.done : c.accent
  return (
    <Card style={{ borderColor: tone === 'info' ? c.line : colour, backgroundColor: tone === 'success' ? c.accentSoft : c.surface }}>
      <Row style={{ alignItems: 'flex-start' }} gap={space.md}>
        <Ionicons name={icon} size={22} color={colour} />
        <View style={{ flex: 1, gap: 2 }} role={tone === 'info' ? undefined : 'alert'}>
          {title ? <Text variant="bodyStrong">{title}</Text> : null}
          <Text variant="small" color={c.textSoft}>
            {body}
          </Text>
        </View>
      </Row>
      {children}
    </Card>
  )
}

export type BrowserAccess = { allowed: true } | { allowed: false; reason: 'demo' | 'token' }

/**
 * Pairing codes, access tokens and Google Calendar need the browser session
 * on the server. The server refuses a device token there (403), and the demo
 * has no such features.
 */
export function useBrowserAccess(): BrowserAccess {
  const { connection } = useConnection()
  if (connection?.mode === 'demo') return { allowed: false, reason: 'demo' }
  if (connection?.mode === 'server' && connection.token !== null) return { allowed: false, reason: 'token' }
  return { allowed: true }
}

/** Explain why a browser-only section does not work here. */
export function BrowserOnly({ access, what }: { access: BrowserAccess; what: string }) {
  if (access.allowed) return null
  return (
    <Notice
      icon="desktop-outline"
      title="Open Tuis in a browser"
      body={access.reason === 'demo' ? `The demo cannot ${what}. Connect to your Tuis server and open it in a browser to ${what}.` : `This device uses a device token. Open Tuis in a browser on the server to ${what}.`}
    />
  )
}

export function errorText(error: unknown): string {
  if (error instanceof ApiError || error instanceof Error) return error.message
  return 'Something went wrong. Try again.'
}

/** Show an error in a dialog. */
export function showError(title: string, error: unknown) {
  const message = errorText(error)
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`)
  else Alert.alert(title, message)
}

