import { Ionicons } from '@expo/vector-icons'
import { Children, type ReactNode } from 'react'
import { View } from 'react-native'
import { Card, Muted, Row, Text, type IconName } from '@/components/ui'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'

export function StatTile({ label, value, icon, tone }: { label: string; value: number | undefined; icon: IconName; tone?: string }) {
  const c = useColors()
  return (
    <View
      style={{ flexGrow: 1, flexBasis: 140, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: space.md, gap: space.xs }}
      accessibilityLabel={`${label}: ${value ?? 'unknown'}`}>
      <Row gap={space.xs}>
        <Ionicons name={icon} size={16} color={tone ?? c.muted} />
        <Muted>{label}</Muted>
      </Row>
      <Text variant="title" color={tone ?? c.text} style={{ fontVariant: ['tabular-nums'] }}>
        {value ?? '–'}
      </Text>
    </View>
  )
}

export function ChartCard({ title, icon, action, children, footer }: { title: string; icon: IconName; action?: ReactNode; children: ReactNode; footer?: string }) {
  const c = useColors()
  return (
    <Card style={{ gap: space.md }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Row>
          <Ionicons name={icon} size={18} color={c.accent} />
          <Text variant="bodyStrong" role="heading" aria-level={2}>
            {title}
          </Text>
        </Row>
        {action}
      </Row>
      {children}
      {footer ? <Muted>{footer}</Muted> : null}
    </Card>
  )
}

/** Cards in one column on a phone and two columns on a larger screen. */
export function CardGrid({ children }: { children: ReactNode }) {
  const layout = useLayoutClass()
  const items = Children.toArray(children)
  if (layout === 'compact') return <View style={{ gap: space.lg }}>{items}</View>
  const left = items.filter((_, i) => i % 2 === 0)
  const right = items.filter((_, i) => i % 2 === 1)
  return (
    <Row gap={space.lg} style={{ alignItems: 'flex-start' }}>
      <View style={{ flex: 1, gap: space.lg }}>{left}</View>
      <View style={{ flex: 1, gap: space.lg }}>{right}</View>
    </Row>
  )
}
