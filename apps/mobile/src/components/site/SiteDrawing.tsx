import { memo, useMemo, useState, type ReactNode } from 'react'
import { ScrollView, View, type LayoutChangeEvent } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSiteDrawing, type DrawOptions } from '@/api/sites'
import { ErrorState, IconButton, Loading, Muted, Row } from '@/components/ui'
import { drawingBox, type Box } from '@/lib/site/placement'
import { radius, space, useColors } from '@/lib/theme'

const ZOOMS = [1, 1.5, 2, 3, 4, 6]

/** Where the drawing is: its box on the site in millimetres, and its size on the screen. */
export interface DrawingFrame {
  box: Box
  width: number
  height: number
  zoom: number
}

// A drag draws the overlay again for each step, but not the drawing.
const Drawing = memo(function Drawing({ xml, width, height }: { xml: string; width: number; height: number }) {
  return <SvgXml xml={xml} width={width} height={height} />
})

/**
 * The drawing of a site from the server: the same SVG that Claude sees as a
 * PNG. It stays white in dark mode, as the project diagrams do. The zoom
 * buttons make it wider, and the box scrolls. Each zoom level asks for a new
 * drawing, so that the labels keep their size and do not cover each other.
 * `overlay` draws on top of it, and `locked` stops the scroll during a drag.
 * The children go directly under the drawing.
 */
export function SiteDrawing({ siteId, options, label, overlay, locked = false, children }: { siteId: number; options?: DrawOptions; label: string; overlay?: (frame: DrawingFrame) => ReactNode; locked?: boolean; children?: ReactNode }) {
  const c = useColors()
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(0)
  const drawing = useSiteDrawing(siteId, { ...options, zoom: ZOOMS[zoom] })
  const svg = drawing.data?.svg
  const box = useMemo(() => (svg ? drawingBox(svg) : null), [svg])
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))

  if (drawing.isPending) return <Loading />
  if (drawing.isError) return <ErrorState error={drawing.error} onRetry={() => drawing.refetch()} />
  const d = drawing.data
  const scale = ZOOMS[zoom]
  // Until the drawing for the new zoom arrives, the old one is stretched.
  // At zoom 1 the whole site shows: a tall block is as high as the box at most.
  const maxHeight = Math.max(320, Math.min(Math.round(width * 1.2), 640))
  const fit = Math.min(width, Math.round((maxHeight * d.width) / d.height))
  const w = Math.round(fit * scale)
  const h = Math.round((w * d.height) / d.width)

  return (
    <View style={{ gap: space.xs }}>
      <View onLayout={onLayout} style={{ backgroundColor: '#ffffff', borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: c.line }} role="img" accessibilityLabel={label} testID="site-drawing">
        {width > 0 && (
          <ScrollView style={{ maxHeight }} nestedScrollEnabled scrollEnabled={!locked}>
            <ScrollView horizontal nestedScrollEnabled scrollEnabled={!locked} contentContainerStyle={{ minWidth: width, justifyContent: 'center' }}>
              <View style={{ width: w, height: h }}>
                <Drawing xml={d.svg} width={w} height={h} />
                {box && overlay?.({ box, width: w, height: h, zoom: scale })}
              </View>
            </ScrollView>
          </ScrollView>
        )}
      </View>
      {children}
      <Row style={{ justifyContent: 'space-between' }}>
        <Muted>{scale === 1 ? 'Zoom in to see the details.' : `Zoom ${scale}×. Scroll to move around.`}</Muted>
        <Row gap={space.xs}>
          <IconButton icon="remove" label="Zoom out" onPress={() => setZoom((z) => Math.max(0, z - 1))} color={zoom === 0 ? c.muted : undefined} />
          <IconButton icon="add" label="Zoom in" onPress={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} color={zoom === ZOOMS.length - 1 ? c.muted : undefined} />
        </Row>
      </Row>
    </View>
  )
}
