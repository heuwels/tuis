import { describe, expect, it } from 'vitest'
import type { Point } from '@/lib/site/geometry'
import { clearBackground, drawingBox, drawingPhoto, fitPhoto, gestureStep, movePhoto, roundPlacement, scalePhoto, turnPhoto, type Placement } from '@/lib/site/placement'
import { renderSite } from '@/lib/site/render'
import { DEMO_FEATURES } from '@/demo/site'

const start: Placement = { x: 1000, y: 2000, mmPerPx: 20, rotation: 10, opacity: 0.6 }

/** Where a pixel of the photo is on the site: the same transform as the drawing. */
function onSite(p: Placement, [px, py]: Point): Point {
  const r = (p.rotation * Math.PI) / 180
  const [x, y] = [px * p.mmPerPx, py * p.mmPerPx]
  return [p.x + x * Math.cos(r) - y * Math.sin(r), p.y + x * Math.sin(r) + y * Math.cos(r)]
}

const near = (a: Point, b: Point) => {
  expect(a[0]).toBeCloseTo(b[0], 3)
  expect(a[1]).toBeCloseTo(b[1], 3)
}

describe('the place of the photo', () => {
  const pixel: Point = [321, 123]
  const about = onSite(start, pixel)

  it('moves', () => {
    expect(movePhoto(start, 50, -100)).toEqual({ ...start, x: 1050, y: 1900 })
  })

  it('keeps the point under the fingers when the size changes', () => {
    const p = scalePhoto(start, 1.5, about)
    expect(p.mmPerPx).toBe(30)
    near(onSite(p, pixel), about)
  })

  it('keeps the point under the fingers when it turns', () => {
    const p = turnPhoto(start, 25, about)
    expect(p.rotation).toBeCloseTo(35)
    near(onSite(p, pixel), about)
  })

  it('keeps the angle in the range of the server', () => {
    expect(turnPhoto({ ...start, rotation: 170 }, 20, about).rotation).toBeCloseTo(-170)
    expect(turnPhoto({ ...start, rotation: -170 }, -20, about).rotation).toBeCloseTo(170)
  })

  it('stops at the smallest size and does not move', () => {
    const p = scalePhoto({ ...start, mmPerPx: 0.01 }, 0.5, about)
    expect(p).toEqual({ ...start, mmPerPx: 0.01 })
  })

  it('covers a box, in the middle', () => {
    const p = fitPhoto(start, { widthPx: 1000, heightPx: 1000 }, { x: 0, y: 0, width: 10_000, height: 40_000 })
    expect(p).toEqual({ x: -15_000, y: 0, mmPerPx: 40, rotation: 0, opacity: 0.6 })
  })

  it('rounds the values to save', () => {
    expect(roundPlacement({ x: 1.6, y: -2.4, mmPerPx: 12.345678, rotation: 1.23456, opacity: 0.6000001 })).toEqual({ x: 2, y: -2, mmPerPx: 12.3457, rotation: 1.23, opacity: 0.6 })
  })
})

describe('a drag', () => {
  it('moves with one finger', () => {
    expect(gestureStep([[10, 10]], [[15, 8]])).toEqual({ dx: 5, dy: -2, scale: 1, turn: 0, centre: [15, 8] })
  })

  it('moves, scales and turns with two fingers', () => {
    const s = gestureStep([[0, 0], [10, 0]], [[5, -5], [5, 15]])!
    expect(s).toMatchObject({ dx: 0, dy: 5, scale: 2, centre: [5, 5] })
    expect(s.turn).toBeCloseTo(90)
  })

  it('takes the short way around', () => {
    const at = (deg: number): Point => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
    expect(gestureStep([[0, 0], at(179)], [[0, 0], at(-179)])!.turn).toBeCloseTo(2)
  })

  it('does not jump when a finger goes down or up', () => {
    expect(gestureStep([[0, 0]], [[0, 0], [100, 100]])).toBeNull()
    expect(gestureStep([[0, 0], [100, 100]], [[100, 100]])).toBeNull()
    expect(gestureStep([], [[1, 1]])).toBeNull()
  })
})

describe('the parts of a drawing', () => {
  const href = 'data:image/png;base64,AAAA'
  const { svg } = renderSite(DEMO_FEATURES, { name: 'Home', backdrop: { ...start, href, widthPx: 100, heightPx: 50 } })

  it('reads the box and the photo', () => {
    const box = drawingBox(svg)!
    expect(box.width).toBeGreaterThan(15_000)
    expect(box.height).toBeGreaterThan(40_000)
    expect(drawingPhoto(svg)).toBe(href)
    expect(drawingPhoto(renderSite(DEMO_FEATURES).svg)).toBeNull()
    expect(drawingBox('<svg></svg>')).toBeNull()
  })

  it('removes only the white background', () => {
    const clear = clearBackground(svg)
    expect(svg.length - clear.length).toBe(/<rect [^>]*\/>/.exec(svg)![0].length)
    expect(clear).toContain('<image ')
  })
})
