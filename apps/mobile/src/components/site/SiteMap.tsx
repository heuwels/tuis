import { useRef, useState } from 'react'
import { View, type GestureResponderEvent } from 'react-native'
import Svg, { Circle, Polygon, Polyline } from 'react-native-svg'
import { useRemoveFeature, useUpdateFeature, type DrawOptions, type FeatureEdit, type SiteDetail, type SiteFeature } from '@/api/sites'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Field, IconButton, Muted, Row } from '@/components/ui'
import { bounds, moveFeature, openingSegment, type Feature, type Geometry, type Point } from '@/lib/site/geometry'
import { featureTitle } from '@/lib/site/labels'
import { dependentsOf, featureAt, moveText, textUnit } from '@/lib/site/select'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { SiteDrawing, type DrawingFrame } from './SiteDrawing'

/** How far a finger can be from a thin shape, and how far it moves before it is a drag, in pixels. */
const REACH = 12
const SLOP = 5
/** One press of an arrow, in millimetres. */
const STEP = 100

interface Draft {
  key: string
  name: string
  move: Point
}

/** The selected feature and the features that move with it, at their new place. */
function Ghost({ shapes, frame, colour }: { shapes: Geometry[]; frame: DrawingFrame; colour: string }) {
  const { box, width, height } = frame
  const px = box.width / width
  const line = { stroke: colour, strokeWidth: 2.5 * px, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
  const area = { ...line, fill: colour, fillOpacity: 0.18 }
  const text = (points: Point[]) => points.map((p) => p.join(',')).join(' ')
  return (
    <Svg width={width} height={height} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}>
      {shapes.map((g, i) => {
        if (g.type === 'polygon') return <Polygon key={i} points={text(g.points)} {...area} />
        if (g.type === 'line') return <Polyline key={i} points={text(g.points)} {...line} strokeWidth={5 * px} strokeOpacity={0.7} fill="none" />
        if (g.type === 'point') return <Circle key={i} cx={g.at[0]} cy={g.at[1]} r={Math.max(g.radius ?? 0, 8 * px)} {...area} />
        return null
      })}
    </Svg>
  )
}

/**
 * The drawing of a site that the household can change. Select a thing on the
 * drawing to rename it or delete it, or drag it to a new place. Nothing is
 * saved before Save, so a few small drags are one entry in the history.
 */
export function SiteMap({ site, options, onDetails }: { site: SiteDetail; options?: DrawOptions; onDetails: (key: string) => void }) {
  const c = useColors()
  const wide = useLayoutClass() === 'expanded'
  const update = useUpdateFeature(site.id)
  const remove = useRemoveFeature(site.id)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [dragging, setDragging] = useState(false)
  // The finger at the start of a touch, and the move of the draft at that time.
  const start = useRef<{ page: Point; at: Point; move: Point; dragged: boolean } | null>(null)

  const features = site.features
  const feature = features.find((f) => f.key === draft?.key) ?? null
  const busy = update.isPending || remove.isPending
  const canMove = !!feature && feature.kind !== 'boundary'
  const moved: Feature[] = feature && draft ? moveFeature(features, feature.key, draft.move[0], draft.move[1]) : []
  const own = moved.find((f) => f.key === feature?.key)
  const moveWords = feature && own ? moveText(feature.geometry, own.geometry) : null
  const renamed = !!feature && !!draft && draft.name.trim() !== (feature.name ?? '')
  const changed = renamed || !!moveWords

  const select = (f: SiteFeature | null) => {
    update.reset()
    remove.reset()
    setDraft(f && { key: f.key, name: f.name ?? '', move: [0, 0] })
  }

  const save = () => {
    if (!feature || !draft) return
    const body: FeatureEdit = {}
    if (renamed) body.name = draft.name.trim() || null
    if (moveWords) body.move = draft.move
    update.mutate({ key: feature.key, body }, { onSuccess: () => setDraft(null) })
  }

  const onDelete = async () => {
    if (!feature) return
    const more = dependentsOf(features, feature.key).map(featureTitle)
    const also = more.length ? `This also deletes: ${more.join(', ')}. ` : ''
    if (await confirm(`Delete "${featureTitle(feature)}"?`, `${also}You can undo this in the history of the site.`, 'Delete')) {
      remove.mutate(feature.key, { onSuccess: () => setDraft(null) })
    }
  }

  const nudge = (dx: number, dy: number) => () => setDraft((d) => d && { ...d, move: [d.move[0] + dx * STEP, d.move[1] + dy * STEP] })

  const overlay = (frame: DrawingFrame) => {
    const { box, width, height, zoom } = frame
    const px = box.width / width
    const shapes: Geometry[] = []
    if (feature) {
      const now = new Map(features.map((f) => [f.key, f.geometry]))
      for (const f of moved) now.set(f.key, f.geometry)
      for (const g of [now.get(feature.key)!, ...moved.filter((f) => f !== own).map((f) => f.geometry)]) {
        const segment = g.type === 'opening' ? openingSegment(g, now.get(g.host)) : null
        if (g.type !== 'opening') shapes.push(g)
        else if (segment) shapes.push({ type: 'line', points: segment })
      }
    }
    // The part of the drawing that takes a drag: the box of the feature, and big enough for a finger.
    const b = canMove && shapes.length ? bounds(shapes.slice(0, 1)) : null
    const grip = b && {
      left: (b.minX - box.x) / px - REACH,
      top: (b.minY - box.y) / px - REACH,
      width: (b.maxX - b.minX) / px + REACH * 2,
      height: (b.maxY - b.minY) / px + REACH * 2,
    }

    const grant = (left: number, top: number) => (e: GestureResponderEvent) => {
      const n = e.nativeEvent
      start.current = { page: [n.pageX, n.pageY], at: [n.locationX + left, n.locationY + top], move: draft?.move ?? [0, 0], dragged: false }
    }
    const release = () => {
      const s = start.current
      start.current = null
      setDragging(false)
      // An unsaved change stays until Save or Cancel.
      if (!s || s.dragged || changed || busy) return
      const p: Point = [box.x + s.at[0] * px, box.y + s.at[1] * px]
      const hit = featureAt(features, p, REACH * px, options?.outline ? 0 : textUnit(features, zoom))
      if (hit?.key !== feature?.key) select(features.find((f) => f.key === hit?.key) ?? null)
    }
    const slide = (drag: boolean) => (e: GestureResponderEvent) => {
      const s = start.current
      if (!s) return
      const [dx, dy] = [e.nativeEvent.pageX - s.page[0], e.nativeEvent.pageY - s.page[1]]
      if (!s.dragged && Math.hypot(dx, dy) < SLOP) return
      s.dragged = true
      if (!drag || busy) return
      const to = (from: number, by: number) => Math.round((from + by * px) / 10) * 10
      setDraft((d) => d && { ...d, move: [to(s.move[0], dx), to(s.move[1], dy)] })
    }
    const cancel = () => {
      start.current = null
      setDragging(false)
    }

    return (
      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={grant(0, 0)}
        onResponderMove={slide(false)}
        onResponderRelease={release}
        onResponderTerminate={cancel}
        testID="site-map"
        style={[{ position: 'absolute', left: 0, top: 0, width, height }, { cursor: 'pointer', userSelect: 'none' } as object]}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
          {shapes.length > 0 && <Ghost shapes={shapes} frame={frame} colour={c.accent} />}
        </View>
        {grip && (
          <View
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => {
              grant(grip.left, grip.top)(e)
              setDragging(true)
              // True stops the scroll views on iOS and Android during the drag.
              return true
            }}
            onResponderMove={slide(true)}
            onResponderRelease={release}
            onResponderTerminate={cancel}
            testID="site-grip"
            style={[{ position: 'absolute', ...grip }, { cursor: 'move', touchAction: 'none', userSelect: 'none' } as object]}
          />
        )}
      </View>
    )
  }

  const error = update.error ?? remove.error
  // Beside the drawing on a wide screen, and directly under it on a phone, so
  // that the drawing and the buttons show at the same time.
  const panel =
    feature && draft ? (
      <View testID="site-selected" style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface }}>
        <Row gap={space.xs}>
          <View style={{ flex: 1 }}>
            <Field value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} onSubmitEditing={() => changed && save()} accessibilityLabel="Name" placeholder={featureTitle({ ...feature, name: null })} maxLength={100} returnKeyType="done" testID="map-name" />
          </View>
          <IconButton icon="trash-outline" label={`Delete ${featureTitle(feature)}`} onPress={() => void (busy || onDelete())} color={c.error} />
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Muted testID="map-move" style={{ flex: 1 }}>
            {!canMove ? 'The boundary stays in place.' : moveWords ? `Moved ${moveWords}` : 'Drag it to move it.'}
          </Muted>
          <Button label={changed ? 'Cancel' : 'Close'} kind="ghost" onPress={() => select(changed ? feature : null)} disabled={busy} testID="map-cancel" />
          <Button label="Save" onPress={save} disabled={!changed || remove.isPending} busy={update.isPending} testID="map-save" />
        </Row>
        {error ? (
          <Muted role="alert" style={{ color: c.error }}>
            {error.message}
          </Muted>
        ) : null}
        <Row style={{ justifyContent: 'space-between' }}>
          {canMove ? (
            <Row gap={0}>
              <IconButton icon="arrow-back" label="Move left" onPress={nudge(-1, 0)} />
              <IconButton icon="arrow-up" label="Move up" onPress={nudge(0, -1)} />
              <IconButton icon="arrow-down" label="Move down" onPress={nudge(0, 1)} />
              <IconButton icon="arrow-forward" label="Move right" onPress={nudge(1, 0)} />
            </Row>
          ) : (
            <View />
          )}
          <Button label="Details" kind="ghost" onPress={() => onDetails(feature.key)} disabled={changed || busy} testID="map-details" />
        </Row>
      </View>
    ) : features.length > 0 ? (
      <Muted>Select something on the drawing to rename, move or delete it.</Muted>
    ) : null

  return (
    <View style={{ flexDirection: wide ? 'row' : 'column', gap: space.lg }}>
      <View style={wide && { flex: 1 }}>
        <SiteDrawing siteId={site.id} options={options} label={`Drawing of ${site.name}`} overlay={overlay} locked={dragging}>
          {!wide && panel}
        </SiteDrawing>
      </View>
      {wide && <View style={{ width: 320 }}>{panel}</View>}
    </View>
  )
}
