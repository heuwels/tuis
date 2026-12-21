import { Image } from 'expo-image'
import { memo, useMemo, useRef, useState, type ComponentRef } from 'react'
import { ScrollView, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { useSetBackdrop, useSiteDrawing, type Backdrop, type SiteDetail } from '@/api/sites'
import { Button, Chip, IconButton, Muted, Row, Text } from '@/components/ui'
import { bounds, type Point } from '@/lib/site/geometry'
import { clearBackground, drawingBox, fitPhoto, gestureStep, movePhoto, roundPlacement, scalePhoto, turnPhoto, type Box, type Placement } from '@/lib/site/placement'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'

const ZOOMS = [1, 2, 4, 8]
const OPACITIES = [0.3, 0.6, 1]

const Lines = memo(function Lines({ xml, width, height }: { xml: string; width: number; height: number }) {
  return <SvgXml xml={xml} width={width} height={height} />
})

const middleOf = (b: Box): Point => [b.x + b.width / 2, b.y + b.height / 2]

/** One or two fingers, or the mouse. */
function touchesOf(e: GestureResponderEvent): Point[] {
  const t = e.nativeEvent.touches
  return (t?.length ? [...t] : [e.nativeEvent]).slice(0, 2).map((p) => [p.pageX, p.pageY])
}

/** The box around the features, or around the photo when the site has none. */
function siteBox(site: SiteDetail, backdrop: Backdrop): Box {
  const b = bounds(site.features.map((f) => f.geometry))
  return b
    ? { x: b.minX, y: b.minY, width: Math.max(b.maxX - b.minX, 1000), height: Math.max(b.maxY - b.minY, 1000) }
    : { x: backdrop.x, y: backdrop.y, width: backdrop.widthPx * backdrop.mmPerPx, height: backdrop.heightPx * backdrop.mmPerPx }
}

function withMargin(box: Box): Box {
  const pad = Math.max(box.width, box.height) * 0.06
  return { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 }
}

/**
 * Line up the photo with the drawing. One finger moves the photo. Two fingers
 * also scale it and turn it. The buttons do the same in small steps, for a
 * mouse, a keyboard and a screen reader. Nothing is saved before Save.
 */
export function PhotoEditor({ site, backdrop, photo, onDone }: { site: SiteDetail; backdrop: Backdrop; photo: string; onDone: () => void }) {
  const c = useColors()
  const compact = useLayoutClass() === 'compact'
  const save = useSetBackdrop(site.id)
  const [saved] = useState<Placement>(() => ({ x: backdrop.x, y: backdrop.y, mmPerPx: backdrop.mmPerPx, rotation: backdrop.rotation, opacity: backdrop.opacity }))
  const [block] = useState(() => siteBox(site, backdrop))
  const [whole] = useState(() => withMargin(block))
  const [placement, setPlacement] = useState(saved)
  const [target, setTarget] = useState<'photo' | 'view'>('photo')
  const [zoom, setZoom] = useState(0)
  const [centre, setCentre] = useState<Point>(() => middleOf(whole))
  const [size, setSize] = useState({ width: 0, height: 0 })
  // Ask for the lines at the zoom, so that the labels keep their size.
  const drawing = useSiteDrawing(site.id, { outline: true, zoom: ZOOMS[zoom] })

  // Pixels of the screen for one millimetre of the site.
  const k = size.width > 0 ? Math.min(size.width / whole.width, size.height / whole.height) * ZOOMS[zoom] : 0
  const left = (x: number) => (x - centre[0]) * k + size.width / 2
  const top = (y: number) => (y - centre[1]) * k + size.height / 2

  // Where the canvas is on the screen, and the fingers at the last event.
  const canvasRef = useRef<ComponentRef<typeof View>>(null)
  const origin = useRef<Point>([0, 0])
  const fingers = useRef<Point[]>([])

  const onGrant = (e: GestureResponderEvent) => {
    fingers.current = touchesOf(e)
    canvasRef.current?.measureInWindow((x, y) => {
      origin.current = [x, y]
    })
  }
  const onMove = (e: GestureResponderEvent) => {
    const now = touchesOf(e)
    const step = gestureStep(fingers.current, now)
    fingers.current = now
    if (!step || k <= 0) return
    const [dx, dy] = [step.dx / k, step.dy / k]
    if (target === 'view') return setCentre(([x, y]) => [x - dx, y - dy])
    const about: Point = [centre[0] + (step.centre[0] - origin.current[0] - size.width / 2) / k, centre[1] + (step.centre[1] - origin.current[1] - size.height / 2) / k]
    setPlacement((p) => turnPhoto(scalePhoto(movePhoto(p, dx, dy), step.scale, about), step.turn, about))
  }

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    setSize({ width: Math.round(width), height: Math.round(height) })
  }

  // One press moves the photo by about two pixels of the screen, in round steps.
  const nudge = k > 0 ? Math.max(10, Math.round(2 / k / 10) * 10) : 100
  const move = (dx: number, dy: number) => () => setPlacement((p) => movePhoto(p, dx * nudge, dy * nudge))
  const scale = (factor: number) => () => setPlacement((p) => scalePhoto(p, factor, centre))
  const turn = (deg: number) => () => setPlacement((p) => turnPhoto(p, deg, centre))
  const zoomTo = (next: number) => {
    setZoom(next)
    if (next === 0) {
      setCentre(middleOf(whole))
      setTarget('photo')
    }
  }

  const next = roundPlacement(placement)
  const before = roundPlacement(saved)
  const changed = (Object.keys(next) as (keyof Placement)[]).some((key) => next[key] !== before[key])
  const onSave = () => (changed ? save.mutate(next, { onSuccess: onDone }) : onDone())

  const svg = drawing.data?.svg
  const lines = useMemo(() => (svg ? { xml: clearBackground(svg), box: drawingBox(svg) } : null), [svg])
  const scaleText = `${((next.mmPerPx * backdrop.widthPx) / 1000).toFixed(1)} m wide, turned ${next.rotation.toFixed(1)}°`

  const canvas = (
    <View
      ref={canvasRef}
      onLayout={onLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={onGrant}
      onResponderMove={onMove}
      testID="photo-canvas"
      role="img"
      accessibilityLabel={`The photo under the drawing of ${site.name}. Use the buttons to move it.`}
      // On the web, a drag on the drawing must not scroll the page or select text.
      style={[{ flex: 1, minHeight: 240, backgroundColor: '#ffffff', borderRadius: radius.md, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }, { touchAction: 'none', userSelect: 'none', cursor: 'move' } as object]}>
      {k > 0 && (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size.width, height: size.height }}>
          <Image
            source={{ uri: photo }}
            contentFit="fill"
            testID="photo-image"
            style={{
              position: 'absolute',
              left: left(placement.x),
              top: top(placement.y),
              width: backdrop.widthPx * placement.mmPerPx * k,
              height: backdrop.heightPx * placement.mmPerPx * k,
              opacity: placement.opacity,
              transform: [{ rotate: `${placement.rotation}deg` }],
              transformOrigin: 'top left',
            }}
          />
          {lines?.box && (
            <View style={{ position: 'absolute', left: left(lines.box.x), top: top(lines.box.y) }}>
              <Lines xml={lines.xml} width={lines.box.width * k} height={lines.box.height * k} />
            </View>
          )}
        </View>
      )}
    </View>
  )

  const controls = (
    <View style={{ gap: space.sm }}>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Row gap={space.xs}>
          <Chip label="Move the photo" selected={target === 'photo'} onPress={() => setTarget('photo')} />
          <Chip label="Move the view" selected={target === 'view'} onPress={() => setTarget('view')} />
        </Row>
        <Row gap={0}>
          <IconButton icon="remove-circle-outline" label="Zoom out" onPress={() => zoomTo(Math.max(0, zoom - 1))} color={zoom === 0 ? c.muted : undefined} />
          <Muted>{`${ZOOMS[zoom]}×`}</Muted>
          <IconButton icon="add-circle-outline" label="Zoom in" onPress={() => zoomTo(Math.min(ZOOMS.length - 1, zoom + 1))} color={zoom === ZOOMS.length - 1 ? c.muted : undefined} />
        </Row>
      </Row>
      <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <Row gap={0}>
          <IconButton icon="arrow-back" label="Move the photo left" onPress={move(-1, 0)} />
          <IconButton icon="arrow-up" label="Move the photo up" onPress={move(0, -1)} />
          <IconButton icon="arrow-down" label="Move the photo down" onPress={move(0, 1)} />
          <IconButton icon="arrow-forward" label="Move the photo right" onPress={move(1, 0)} />
        </Row>
        <Row gap={0}>
          <IconButton icon="contract-outline" label="Make the photo smaller" onPress={scale(1 / 1.01)} />
          <IconButton icon="expand-outline" label="Make the photo larger" onPress={scale(1.01)} />
          <IconButton icon="refresh" label="Turn the photo left" onPress={turn(-0.5)} style={{ transform: [{ scaleX: -1 }] }} />
          <IconButton icon="refresh" label="Turn the photo right" onPress={turn(0.5)} />
        </Row>
      </Row>
      <Row style={{ flexWrap: 'wrap' }} gap={space.xs}>
        <Text variant="label" color={c.textSoft}>
          Photo strength
        </Text>
        {OPACITIES.map((o) => (
          <Chip key={o} label={`${o * 100}%`} selected={placement.opacity === o} onPress={() => setPlacement((p) => ({ ...p, opacity: o }))} />
        ))}
      </Row>
      <Muted testID="photo-values">{scaleText}</Muted>
      {save.error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {save.error.message}
        </Muted>
      ) : null}
      <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        <Button label="Fit to the block" kind="ghost" onPress={() => setPlacement((p) => fitPhoto(p, backdrop, block))} testID="photo-fit" />
        <Button label="Reset" kind="ghost" onPress={() => setPlacement(saved)} disabled={!changed} testID="photo-reset" />
        <Button label="Save" onPress={onSave} busy={save.isPending} testID="photo-save" />
      </Row>
    </View>
  )

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, padding: compact ? space.md : space.xl, gap: space.md, flexDirection: compact ? 'column' : 'row' }}>
      {canvas}
      {compact ? (
        controls
      ) : (
        <ScrollView style={{ width: 340, flexGrow: 0 }} contentContainerStyle={{ gap: space.md }}>
          <Muted>Drag the photo until it lines up with the drawing. Then use the buttons for small steps. The drawing does not change.</Muted>
          {controls}
        </ScrollView>
      )}
    </View>
  )
}
