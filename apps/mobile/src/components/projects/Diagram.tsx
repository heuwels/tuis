import { useState } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import { SvgXml } from 'react-native-svg'
import type { ProjectDiagram } from '@/api/projects'
import { BarChart, PieChart, TimelineChart } from '@/components/charts'
import { Muted, Text } from '@/components/ui'
import { price, svgAspect } from '@/lib/projects'
import { radius, space, useColors } from '@/lib/theme'

function SvgDiagram({ svg, label }: { svg: string; label: string }) {
  const [width, setWidth] = useState(0)
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))
  const height = Math.round(width * svgAspect(svg))
  return (
    // Claude draws for a light page. The card stays white in dark mode too.
    <View onLayout={onLayout} style={{ backgroundColor: '#ffffff', borderRadius: radius.md, overflow: 'hidden', minHeight: 40 }} accessibilityLabel={label} role="img">
      {width > 0 && <SvgXml xml={svg} width={width} height={height} />}
    </View>
  )
}

export function Diagram({ diagram }: { diagram: ProjectDiagram }) {
  const c = useColors()
  const chart = diagram.chart
  const format = chart && chart.type !== 'timeline' && chart.unit === '$' ? price : (n: number) => `${n}${chart && chart.type !== 'timeline' && chart.unit && chart.unit !== '$' ? ` ${chart.unit}` : ''}`
  return (
    <View style={{ gap: space.sm }} testID={`diagram-${diagram.key}`}>
      <Text variant="bodyStrong">{diagram.title}</Text>
      {diagram.kind === 'svg' && diagram.svg ? (
        <SvgDiagram svg={diagram.svg} label={diagram.title} />
      ) : chart?.type === 'timeline' ? (
        <TimelineChart items={chart.items} accessibilityLabel={diagram.title} />
      ) : chart?.type === 'pie' ? (
        <PieChart data={chart.data} format={format} accessibilityLabel={diagram.title} />
      ) : chart?.type === 'bar' ? (
        <BarChart data={chart.data} accessibilityLabel={diagram.title} />
      ) : (
        <Muted>This diagram cannot show on this device.</Muted>
      )}
      {diagram.caption ? <Muted style={{ color: c.textSoft }}>{diagram.caption}</Muted> : null}
    </View>
  )
}
