import { Ionicons } from '@expo/vector-icons'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fonts, MAX_WIDTH, personColor, radius, space, type, useColors, useLayoutClass } from '@/lib/theme'

export type IconName = ComponentProps<typeof Ionicons>['name']

// ---------------------------------------------------------------- Text

type Variant = keyof typeof type

export function Text({ variant = 'body', color, style, ...props }: TextProps & { variant?: Variant; color?: string }) {
  const c = useColors()
  return <RNText {...props} style={[type[variant], { color: color ?? c.text }, style]} />
}

export function Muted(props: TextProps & { variant?: Variant }) {
  const c = useColors()
  return <Text variant="small" color={c.muted} {...props} />
}

// ---------------------------------------------------------------- Layout

interface ScreenProps {
  children: ReactNode
  scroll?: boolean
  refreshing?: boolean
  onRefresh?: () => void
  /** Runs when a finger starts to scroll. */
  onScrollStart?: () => void
  /** Use the full width, for grids on large screens. */
  wide?: boolean
  contentStyle?: StyleProp<ViewStyle>
}

/** A screen body: padding, a maximum width on large screens, and pull to refresh. */
export function Screen({ children, scroll = true, refreshing = false, onRefresh, onScrollStart, wide, contentStyle }: ScreenProps) {
  const c = useColors()
  const layout = useLayoutClass()
  const pad = layout === 'compact' ? space.lg : space.xl
  const inner = [{ width: '100%', maxWidth: wide ? undefined : MAX_WIDTH, alignSelf: 'center', padding: pad, gap: space.lg } as ViewStyle, contentStyle]
  if (!scroll) return <View style={[{ flex: 1, backgroundColor: c.bg }, inner]}>{children}</View>
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={[inner, { paddingBottom: space.xxl * 2 }]}
      keyboardShouldPersistTaps="handled"
      onScrollBeginDrag={onScrollStart}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.muted} /> : undefined}>
      {children}
    </ScrollView>
  )
}

export function Row({ children, gap = space.sm, style }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
}

/** A row of chips. It scrolls sideways on a phone and wraps on a larger screen. */
export function ChipRow({ children }: { children: ReactNode }) {
  const layout = useLayoutClass()
  if (layout !== 'compact') return <Row style={{ flexWrap: 'wrap' }}>{children}</Row>
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, marginHorizontal: -space.lg }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.lg, alignItems: 'center' }} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  )
}

export function Card({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  const c = useColors()
  const base: ViewStyle = { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, padding: space.lg, gap: space.sm }
  if (!onPress) return <View style={[base, style]}>{children}</View>
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [base, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  )
}

export function SectionHeader({ title, count, action }: { title: string; count?: number; action?: ReactNode }) {
  const c = useColors()
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: space.sm }}>
      <Row gap={space.xs}>
        <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }} role="heading" aria-level={2}>
          {title}
        </Text>
        {count !== undefined && <Text variant="label" color={c.muted}>{`· ${count}`}</Text>}
      </Row>
      {action}
    </Row>
  )
}

export function Divider() {
  const c = useColors()
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line }} />
}

// ---------------------------------------------------------------- Controls

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger'

export function Button({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  busy,
  style,
  testID,
}: {
  label: string
  onPress: () => void
  kind?: ButtonKind
  icon?: IconName
  disabled?: boolean
  busy?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}) {
  const c = useColors()
  const bg = { primary: c.accent, secondary: c.surface2, ghost: 'transparent', danger: c.error }[kind]
  const fg = { primary: c.accentInk, secondary: c.text, ghost: c.accent, danger: '#ffffff' }[kind]
  const off = disabled || busy
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={off}
      role="button"
      accessibilityLabel={label}
      aria-disabled={!!off}
      aria-busy={!!busy}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        { minHeight: 44, borderRadius: radius.md, paddingHorizontal: space.lg, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: space.sm },
        (pressed || hovered) && !off && { opacity: 0.85 },
        off && { opacity: 0.5 },
        style,
      ]}>
      {busy ? <ActivityIndicator color={fg} /> : icon ? <Ionicons name={icon} size={18} color={fg} aria-hidden /> : null}
      <Text variant="bodyStrong" color={fg}>
        {label}
      </Text>
    </Pressable>
  )
}

export function IconButton({ icon, label, onPress, color, size = 22, style }: { icon: IconName; label: string; onPress: () => void; color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => [{ width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' }, pressed && { backgroundColor: c.surface2 }, style]}>
      <Ionicons name={icon} size={size} color={color ?? c.text} />
    </Pressable>
  )
}

export function Field({ label, error, style, ref, ...props }: TextInputProps & { label?: string; error?: string | null; ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      {label && (
        <Text variant="label" color={c.textSoft}>
          {label}
        </Text>
      )}
      <TextInput
        ref={ref}
        placeholderTextColor={c.muted}
        accessibilityLabel={label ?? props.placeholder}
        {...props}
        style={[
          { minHeight: 44, borderRadius: radius.md, borderWidth: 1, borderColor: error ? c.error : c.line, backgroundColor: c.surface, paddingHorizontal: space.md, paddingVertical: space.sm, color: c.text, fontFamily: fonts.regular, fontSize: 16 },
          props.multiline && { minHeight: 88, textAlignVertical: 'top' },
          style as StyleProp<TextStyle>,
        ]}
      />
      {error ? <Text variant="small" color={c.error} role="alert">{error}</Text> : null}
    </View>
  )
}

export function Chip({ label, selected, onPress, color, icon }: { label: string; selected?: boolean; onPress?: () => void; color?: string; icon?: IconName }) {
  const c = useColors()
  const content = (
    <>
      {color && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />}
      {icon && <Ionicons name={icon} size={14} color={selected ? c.accentInk : c.textSoft} aria-hidden />}
      <Text variant="small" color={selected ? c.accentInk : c.textSoft} style={{ fontFamily: fonts.medium }}>
        {label}
      </Text>
    </>
  )
  const style: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: selected ? c.accent : c.surface2 }
  if (!onPress) return <View style={style}>{content}</View>
  return (
    <Pressable onPress={onPress} role="button" aria-pressed={!!selected} accessibilityLabel={label} style={({ pressed }) => [style, pressed && { opacity: 0.8 }]}>
      {content}
    </Pressable>
  )
}

export function Checkbox({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  const c = useColors()
  return (
    <Pressable onPress={onPress} role="checkbox" aria-checked={checked} aria-label={label} hitSlop={10}>
      <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: checked ? c.accent : c.muted, backgroundColor: checked ? c.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        {checked && <Ionicons name="checkmark" size={16} color={c.accentInk} />}
      </View>
    </Pressable>
  )
}

export function Avatar({ name, color, size = 32 }: { name: string; color?: string | null; size?: number }) {
  const bg = personColor(color)
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={name}>
      <RNText style={{ color: '#fff', fontFamily: fonts.semibold, fontSize: size * 0.42 }}>{name.slice(0, 1).toUpperCase()}</RNText>
    </View>
  )
}

export function ProgressBar({ value, color }: { value: number; color?: string }) {
  const c = useColors()
  const pct = Math.max(0, Math.min(1, value)) * 100
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color ?? c.accent }} />
    </View>
  )
}

// ---------------------------------------------------------------- States

/** After this long, Loading says that the server is slow to answer. */
export const SLOW_MS = 5000

export function Loading({ label = 'Loading' }: { label?: string }) {
  const c = useColors()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), SLOW_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <View style={{ padding: space.xxl, alignItems: 'center', gap: space.sm }} accessibilityLabel={label}>
      <ActivityIndicator color={c.muted} />
      {slow && (
        <Text variant="body" color={c.muted} style={{ textAlign: 'center' }} testID="loading-slow">
          The server is slow to answer. Check that this device can reach it, for example that the VPN is on.
        </Text>
      )}
    </View>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  const c = useColors()
  return (
    <View style={{ alignItems: 'center', padding: space.xxl, gap: space.sm }}>
      <Ionicons name={icon} size={40} color={c.muted} />
      <Text variant="bodyStrong" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body && <Muted style={{ textAlign: 'center' }}>{body}</Muted>}
      {action}
    </View>
  )
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const c = useColors()
  const message = error instanceof Error ? error.message : 'Something went wrong.'
  return (
    <Card style={{ borderColor: c.error }}>
      <Row>
        <Ionicons name="warning-outline" size={20} color={c.error} />
        <Text style={{ flex: 1 }} role="alert">
          {message}
        </Text>
      </Row>
      {onRetry && <Button label="Try again" kind="secondary" onPress={onRetry} />}
    </Card>
  )
}

// ---------------------------------------------------------------- Sheet

/**
 * A modal panel. On a phone it is a bottom sheet. On a tablet or a desktop it is a centred dialog.
 */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const c = useColors()
  const insets = useSafeAreaInsets()
  const layout = useLayoutClass()
  const compact = layout === 'compact'

  useEffect(() => {
    if (!open || Platform.OS !== 'web') return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  return (
    <Modal visible={open} transparent animationType={compact ? 'slide' : 'fade'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: compact ? 'flex-end' : 'center', alignItems: 'center' }}>
          <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} onPress={onClose} accessibilityLabel="Close" />
          <View
            role="dialog"
            aria-label={title}
            style={{
              width: '100%',
              maxWidth: compact ? undefined : 560,
              maxHeight: compact ? '92%' : '85%',
              backgroundColor: c.bg,
              borderTopLeftRadius: radius.lg,
              borderTopRightRadius: radius.lg,
              borderBottomLeftRadius: compact ? 0 : radius.lg,
              borderBottomRightRadius: compact ? 0 : radius.lg,
              paddingBottom: compact ? insets.bottom : 0,
              overflow: 'hidden',
            }}>
            <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: space.sm }}>
              <Text variant="heading" style={{ flex: 1 }}>
                {title}
              </Text>
              <IconButton icon="close" label="Close" onPress={onClose} />
            </Row>
            <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0, gap: space.lg }} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
            {footer && <View style={{ padding: space.lg, paddingTop: space.sm, gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>{footer}</View>}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}
