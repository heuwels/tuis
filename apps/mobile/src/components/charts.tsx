import { useState } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg'
import { Text } from '@/components/ui'
import { fonts, useColors } from '@/lib/theme'

// Small charts drawn with react-native-svg. They work on iOS, Android and the
// web. Each chart fills the width of its parent.

export interface ChartPoint {
  label: string
  value: number
}

const AXIS = 28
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
              <SvgText key={`l${i}`} x={AXIS + i * slot + slot / 2} y={height - 4} fontSize={10} fill={c.muted} textAnchor="middle" fontFamily={fonts.regular}>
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

/** A line chart. Each series has one value for each label. A null value makes a gap. */
export function LineChart({ labels, series, height = 180, accessibilityLabel, minZero = false }: { labels: string[]; series: LineSeries[]; height?: number; accessibilityLabel: string; minZero?: boolean }) {
  const c = useColors()
  const [width, onLayout] = useWidth()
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
  return (
    <View onLayout={onLayout} style={{ height }} accessibilityLabel={accessibilityLabel} role="img">
      {width > 0 && (
        <Svg width={width} height={height}>
          <SvgText x={AXIS - 6} y={14} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {shortNumber(max)}
          </SvgText>
          <SvgText x={AXIS - 6} y={plotH + 8} fontSize={10} fill={c.muted} textAnchor="end" fontFamily={fonts.regular}>
            {shortNumber(min)}
          </SvgText>
          <Line x1={AXIS} x2={width} y1={plotH + 8} y2={plotH + 8} stroke={c.line} strokeWidth={1} />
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
              </G>
            )
          })}
          {labels.map((l, i) =>
            i % step === 0 ? (
              <SvgText key={`l${i}`} x={x(i)} y={height - 4} fontSize={10} fill={c.muted} textAnchor="middle" fontFamily={fonts.regular}>
                {l}
              </SvgText>
            ) : null,
          )}
        </Svg>
      )}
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
