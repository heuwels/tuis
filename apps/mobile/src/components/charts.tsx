import { useState } from 'react'
import { Pressable, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg'
import { Muted, Text } from '@/components/ui'
import { timelineBars } from '@/lib/projects'
import { fonts, useColors, type Colors } from '@/lib/theme'

// Small charts drawn with react-native-svg. They work on iOS, Android and the
// web. Each chart fills the width of its parent.

export interface ChartPoint {
  label: string
  value: number
}

// Room for the longest axis label, such as "708.2k" or "$655k".
const AXIS = 40
const LABEL_HEIGHT = 18

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0)
  return [width, (e) => setWidth(Math.round(e.nativeEvent.layout.width))]
}

function niceMax(max: number): number {
  if (max <= 0) return 1
  const step = 10 ** Math.floor(Math.log10(max))
  return Math.ceil(max / step) * step
}

function shortNumber(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${Math.round(value / 100_000) / 10}m`
  if (Math.abs(value) >= 1000) return `${Math.round(value / 100) / 10}k`
  return String(Math.round(value * 10) / 10)
}

/** Only some labels fit under a chart with many points. */
function labelStep(count: number, width: number): number {
  const fit = Math.max(1, Math.floor(width / 44))
  return Math.max(1, Math.ceil(count / fit))
}

export function BarChart({ data, height = 160, color, accessibilityLabel }: { data: ChartPoint[]; height?: number; color?: string; accessibilityLabel: string }) {
  const c = useColors()
  const [width, onLayout] = useWidth()
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const plotW = Math.max(0, width - AXIS)
  const plotH = height - LABEL_HEIGHT
  const slot = data.length ? plotW / data.length : 0
  const barW = Math.max(2, Math.min(32, slot * 0.6))
  const step = labelStep(data.length, plotW)
  return (
    <View onLayout={onLayout} style={{ height }} accessibilityLabel={accessibilityLabel} role="img">
      {width > 0 && (
        <Svg width={width} height={height}>
          <SvgText x={AXIS - 6} y={10} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {shortNumber(max)}
          </SvgText>
          <SvgText x={AXIS - 6} y={plotH} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            0
          </SvgText>
          <Line x1={AXIS} x2={width} y1={plotH} y2={plotH} stroke={c.line} strokeWidth={1} />
          {data.map((d, i) => {
            const h = (Math.max(0, d.value) / max) * (plotH - 6)
            const x = AXIS + i * slot + (slot - barW) / 2
            return <Rect key={i} x={x} y={plotH - h} width={barW} height={h} rx={3} fill={color ?? c.accent} />
          })}
          {data.map((d, i) =>
            i % step === 0 ? (
              <SvgText key={`l${i}`} x={Math.min(AXIS + i * slot + slot / 2, width - 24)} y={height - 4} fontSize={10} fill={c.muted} textAnchor="middle" fontFamily={fonts.regular}>
                {d.label}
              </SvgText>
            ) : null,
          )}
        </Svg>
      )}
    </View>
  )
}

export interface LineSeries {
  name: string
  color?: string
  values: (number | null)[]
}

/**
 * Where a tap is, from the left edge of the chart. On the web, locationX is
 * relative to the SVG part under the pointer, so measure from the chart box.
 */
function localX(e: GestureResponderEvent): number {
  const n = e.nativeEvent as { locationX?: number; clientX?: number }
  const box = (e.currentTarget as unknown as { getBoundingClientRect?: () => { left: number } }).getBoundingClientRect?.()
  if (box && typeof n.clientX === 'number') return n.clientX - box.left
  return n.locationX ?? 0
}

/** A tap target for each point, and the caption under the chart for the chosen point. */
function useSelection(count: number) {
  const [chosen, setChosen] = useState<number | null>(null)
  const index = chosen !== null && chosen < count ? chosen : count - 1
  return [index, setChosen] as const
}

/**
 * A line chart. Each series has one value for each label. A null value makes a gap.
 * With detail, a tap on the chart chooses a point, and the caption under the chart
 * describes it. The last point is chosen at first.
 */
export function LineChart({
  labels,
  series,
  height = 180,
  accessibilityLabel,
  minZero = false,
  format = shortNumber,
  detail,
}: {
  labels: string[]
  series: LineSeries[]
  height?: number
  accessibilityLabel: string
  minZero?: boolean
  format?: (value: number) => string
  detail?: (index: number) => string
}) {
  const c = useColors()
  const [width, onLayout] = useWidth()
  const [chosen, choose] = useSelection(labels.length)
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null))
  const rawMin = all.length ? Math.min(...all) : 0
  const rawMax = all.length ? Math.max(...all) : 1
  const min = minZero ? 0 : rawMin - (rawMax - rawMin) * 0.1
  const max = rawMax === min ? min + 1 : rawMax + (rawMax - rawMin) * 0.1
  const plotW = Math.max(0, width - AXIS - 8)
  const plotH = height - LABEL_HEIGHT - 8
  const x = (i: number) => AXIS + (labels.length <= 1 ? plotW / 2 : (i / (labels.length - 1)) * plotW)
  const y = (v: number) => 8 + plotH - ((v - min) / (max - min)) * plotH
  const step = labelStep(labels.length, plotW)
  const slot = labels.length > 1 ? plotW / (labels.length - 1) : plotW
  const chart = (
    <View onLayout={onLayout} style={{ height }} accessibilityLabel={accessibilityLabel} role="img">
      {width > 0 && (
        <Svg width={width} height={height}>
          <SvgText x={AXIS - 6} y={14} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {format(max)}
          </SvgText>
          <SvgText x={AXIS - 6} y={plotH + 8} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {format(min)}
          </SvgText>
          <Line x1={AXIS} x2={width} y1={plotH + 8} y2={plotH + 8} stroke={c.line} strokeWidth={1} />
          {detail && labels.length > 0 && <Line x1={x(chosen)} x2={x(chosen)} y1={8} y2={plotH + 8} stroke={c.line} strokeWidth={1} />}
          {series.map((s, si) => {
            const segments: string[][] = [[]]
            s.values.forEach((v, i) => {
              if (v === null) segments.push([])
              else segments[segments.length - 1].push(`${x(i)},${y(v)}`)
            })
            const stroke = s.color ?? c.accent
            return (
              <G key={si}>
                {segments.filter((p) => p.length > 1).map((p, pi) => (
                  <Polyline key={pi} points={p.join(' ')} fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                ))}
                {s.values.map((v, i) => (v === null ? null : <Circle key={i} cx={x(i)} cy={y(v)} r={labels.length > 30 ? 1.5 : 3} fill={stroke} />))}
                {detail && s.values[chosen] != null && <Circle cx={x(chosen)} cy={y(s.values[chosen]!)} r={5} fill={stroke} stroke={c.surface} strokeWidth={2} />}
              </G>
            )
          })}
          {labels.map((l, i) =>
            i % step === 0 ? (
              <SvgText key={`l${i}`} x={Math.min(x(i), width - 24)} y={height - 4} fontSize={10} fill={c.muted} textAnchor="middle" fontFamily={fonts.regular}>
                {l}
              </SvgText>
            ) : null,
          )}
        </Svg>
      )}
    </View>
  )
  if (!detail || !labels.length) return chart
  const onPress = (e: GestureResponderEvent) => choose(Math.max(0, Math.min(labels.length - 1, Math.round((localX(e) - AXIS) / slot))))
  return (
    <View>
      <Pressable onPress={onPress} accessible={false}>
        {chart}
      </Pressable>
      <Muted testID="chart-detail">{detail(chosen)}</Muted>
    </View>
  )
}

/** A bar with rounded top corners, so that the data end is round and the base is square. */
function topRounded(x: number, y: number, w: number, h: number, r: number): string {
  const k = Math.min(r, w / 2, h)
  return `M ${x} ${y + h} L ${x} ${y + k} Q ${x} ${y} ${x + k} ${y} L ${x + w - k} ${y} Q ${x + w} ${y} ${x + w} ${y + k} L ${x + w} ${y + h} Z`
}

/**
 * Stacked bars: the series stack from the bottom up, with a 2 px gap between
 * the parts. A tap on a bar chooses it, and the caption under the chart
 * describes it. The last bar is chosen at first.
 */
export function StackedBarChart({
  labels,
  series,
  height = 180,
  accessibilityLabel,
  format = shortNumber,
  detail,
}: {
  labels: string[]
  series: { name: string; color: string; values: number[] }[]
  height?: number
  accessibilityLabel: string
  format?: (value: number) => string
  detail?: (index: number) => string
}) {
  const c = useColors()
  const [width, onLayout] = useWidth()
  const [chosen, choose] = useSelection(labels.length)
  const totals = labels.map((_, i) => series.reduce((sum, s) => sum + Math.max(0, s.values[i] ?? 0), 0))
  const max = niceMax(Math.max(0, ...totals))
  const plotW = Math.max(0, width - AXIS)
  const plotH = height - LABEL_HEIGHT
  const slot = labels.length ? plotW / labels.length : 0
  const barW = Math.max(3, Math.min(28, slot * 0.6))
  const step = labelStep(labels.length, plotW)
  const scale = (v: number) => (v / max) * (plotH - 6)
  const chart = (
    <View onLayout={onLayout} style={{ height }} accessibilityLabel={accessibilityLabel} role="img">
      {width > 0 && (
        <Svg width={width} height={height}>
          <SvgText x={AXIS - 6} y={10} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {format(max)}
          </SvgText>
          <SvgText x={AXIS - 6} y={plotH} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            0
          </SvgText>
          <Line x1={AXIS} x2={width} y1={plotH} y2={plotH} stroke={c.line} strokeWidth={1} />
          {detail && labels.length > 0 && <Rect x={AXIS + chosen * slot} y={0} width={slot} height={plotH} rx={4} fill={c.line} opacity={0.9} />}
          {labels.map((_, i) => {
            const x = AXIS + i * slot + (slot - barW) / 2
            let top = plotH
            const parts = series.map((s) => ({ color: s.color, h: scale(Math.max(0, s.values[i] ?? 0)) })).filter((part) => part.h > 0)
            return (
              <G key={i}>
                {parts.map((part, pi) => {
                  const last = pi === parts.length - 1
                  // A 2 px gap above each part but the last one.
                  const h = Math.max(1, last ? part.h : part.h - 2)
                  const y = top - part.h
                  top = y
                  return last ? <Path key={pi} d={topRounded(x, y, barW, h, 3)} fill={part.color} /> : <Rect key={pi} x={x} y={y + 2} width={barW} height={h} fill={part.color} />
                })}
              </G>
            )
          })}
          {labels.map((l, i) =>
            i % step === 0 ? (
              // A label at the right edge ends at the edge, so that it is not cut off.
              <SvgText key={`l${i}`} x={Math.min(AXIS + i * slot + slot / 2, width - 24)} y={height - 4} fontSize={10} fill={c.muted} textAnchor="middle" fontFamily={fonts.regular}>
                {l}
              </SvgText>
            ) : null,
          )}
        </Svg>
      )}
    </View>
  )
  if (!detail || !labels.length) return chart
  const onPress = (e: GestureResponderEvent) => choose(Math.max(0, Math.min(labels.length - 1, Math.floor((localX(e) - AXIS) / slot))))
  return (
    <View>
      <Pressable onPress={onPress} accessible={false}>
        {chart}
      </Pressable>
      <Muted testID="chart-detail">{detail(chosen)}</Muted>
    </View>
  )
}

/** A key for the series of a chart. */
export function ChartKey({ items }: { items: { name: string; color: string }[] }) {
  const c = useColors()
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {items.map((item) => (
        <View key={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: item.color }} />
          <Text variant="small" color={c.textSoft}>
            {item.name}
          </Text>
        </View>
      ))}
    </View>
  )
}

/** Colours for the parts of a chart, in order. */
export function chartPalette(c: Colors): string[] {
  return [c.accent, c.late, c.today, '#5b7fa6', '#8a6fb0', '#4f9a94', '#b07a5b', c.muted]
}

function arc(cx: number, cy: number, r: number, inner: number, from: number, to: number): string {
  // A full circle needs two arcs.
  if (to - from >= Math.PI * 2 - 1e-6) to = from + Math.PI * 2 - 1e-4
  const p = (radius: number, a: number) => `${cx + radius * Math.sin(a)} ${cy - radius * Math.cos(a)}`
  const large = to - from > Math.PI ? 1 : 0
  return `M ${p(r, from)} A ${r} ${r} 0 ${large} 1 ${p(r, to)} L ${p(inner, to)} A ${inner} ${inner} 0 ${large} 0 ${p(inner, from)} Z`
}

/** A ring chart with a key. The centre shows the total. */
export function PieChart({ data, size = 160, format = String, accessibilityLabel }: { data: ChartPoint[]; size?: number; format?: (n: number) => string; accessibilityLabel: string }) {
  const c = useColors()
  const colors = chartPalette(c)
  const parts = data.filter((d) => d.value > 0)
  const total = parts.reduce((sum, d) => sum + d.value, 0)
  let at = 0
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16 }} accessibilityLabel={accessibilityLabel} role="img">
      <Svg width={size} height={size}>
        {total === 0 ? (
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 1} fill={c.surface2} />
        ) : (
          parts.map((d, i) => {
            const from = at
            at += (d.value / total) * Math.PI * 2
            return <Path key={i} d={arc(size / 2, size / 2, size / 2 - 1, size * 0.3, from, at)} fill={colors[i % colors.length]} />
          })
        )}
        <SvgText x={size / 2} y={size / 2 + 5} fontSize={14} fill={c.text} textAnchor="middle" fontFamily={fonts.semibold}>
          {format(Math.round(total * 100) / 100)}
        </SvgText>
      </Svg>
      <View style={{ gap: 6, flexShrink: 1, minWidth: 140 }}>
        {parts.map((d, i) => (
          <View key={d.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors[i % colors.length] }} />
            <Text variant="small" color={c.textSoft} style={{ flexShrink: 1 }}>
              {`${d.label} · ${format(d.value)}`}
            </Text>
          </View>
        ))}
      </View>
    </View>
  )
}

/** Bars on a line of dates, one row for each item. */
export function TimelineChart({ items, accessibilityLabel }: { items: { label: string; start: string; end: string }[]; accessibilityLabel: string }) {
  const c = useColors()
  const [width, onLayout] = useWidth()
  const t = timelineBars(items)
  const labelW = Math.min(140, width * 0.38)
  const plotW = Math.max(0, width - labelW - 8)
  const row = 26
  const height = t.bars.length * row + LABEL_HEIGHT
  const short = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short' })
  return (
    <View onLayout={onLayout} style={{ height }} accessibilityLabel={accessibilityLabel} role="img">
      {width > 0 && (
        <Svg width={width} height={height}>
          {t.bars.map((b, i) => (
            <G key={i}>
              <SvgText x={0} y={i * row + 17} fontSize={11} fill={c.textSoft} fontFamily={fonts.regular}>
                {b.label.length > 22 ? `${b.label.slice(0, 21)}…` : b.label}
              </SvgText>
              <Rect x={labelW + 8} y={i * row + 6} width={plotW} height={14} rx={3} fill={c.surface2} />
              <Rect x={labelW + 8 + b.left * plotW} y={i * row + 6} width={Math.max(4, b.width * plotW)} height={14} rx={3} fill={c.accent} />
            </G>
          ))}
          <SvgText x={labelW + 8} y={height - 4} fontSize={10} fill={c.muted} fontFamily={fonts.regular}>
            {t.start ? short(t.start) : ''}
          </SvgText>
          <SvgText x={width} y={height - 4} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {t.end ? short(t.end) : ''}
          </SvgText>
        </Svg>
      )}
    </View>
  )
}
