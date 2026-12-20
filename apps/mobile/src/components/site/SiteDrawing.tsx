import { useState } from 'react'
import { ScrollView, View, type LayoutChangeEvent } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSiteDrawing, type DrawOptions } from '@/api/sites'
import { ErrorState, IconButton, Loading, Muted, Row } from '@/components/ui'
import { radius, space, useColors } from '@/lib/theme'

const ZOOMS = [1, 1.5, 2, 3, 4, 6]

/**
 * The drawing of a site from the server: the same SVG that Claude sees as a
 * PNG. It stays white in dark mode, as the project diagrams do. The zoom
 * buttons make it wider, and the box scrolls. Each zoom level asks for a new
 * drawing, so that the labels keep their size and do not cover each other.
 */
export function SiteDrawing({ siteId, options, label }: { siteId: number; options?: DrawOptions; label: string }) {
  const c = useColors()
  const [width, setWidth] = useState(0)
  const [zoom, setZoom] = useState(0)
  const drawing = useSiteDrawing(siteId, { ...options, zoom: ZOOMS[zoom] })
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
          <ScrollView style={{ maxHeight }} nestedScrollEnabled>
            <ScrollView horizontal nestedScrollEnabled contentContainerStyle={{ minWidth: width, justifyContent: 'center' }}>
              <SvgXml xml={d.svg} width={w} height={h} />
            </ScrollView>
          </ScrollView>
        )}
      </View>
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
