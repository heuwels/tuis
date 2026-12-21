// The place of the photo under the drawing. The photo has its top left corner
// at x and y in millimetres, and it turns around that corner, as in
// renderSite(). Pure, so that the unit tests can import it.
import type { Point } from './geometry'

export interface Placement {
  x: number
  y: number
  mmPerPx: number
  /** Degrees, clockwise. */
  rotation: number
  /** 0 to 1. */
  opacity: number
}

/** A rectangle on the site, in millimetres. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

// The limits of the server (setBackdrop in src/lib/site/store.ts).
const MIN_SCALE = 0.01
const MAX_SCALE = 10_000
const LIMIT_MM = 1_000_000

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export function movePhoto<P extends Placement>(p: P, dx: number, dy: number): P {
  return { ...p, x: clamp(p.x + dx, -LIMIT_MM, LIMIT_MM), y: clamp(p.y + dy, -LIMIT_MM, LIMIT_MM) }
}

/** Make the photo larger or smaller. The point `about` of the photo stays where it is. */
export function scalePhoto<P extends Placement>(p: P, factor: number, about: Point): P {
  const mmPerPx = clamp(p.mmPerPx * factor, MIN_SCALE, MAX_SCALE)
  const f = mmPerPx / p.mmPerPx
  return movePhoto({ ...p, mmPerPx }, (p.x - about[0]) * (f - 1), (p.y - about[1]) * (f - 1))
}

/** Turn the photo clockwise. The point `about` of the photo stays where it is. */
export function turnPhoto<P extends Placement>(p: P, degrees: number, about: Point): P {
  const r = (degrees * Math.PI) / 180
  const [dx, dy] = [p.x - about[0], p.y - about[1]]
  const x = about[0] + dx * Math.cos(r) - dy * Math.sin(r)
  const y = about[1] + dx * Math.sin(r) + dy * Math.cos(r)
  // Keep the angle from -180 to 180. The server takes -360 to 360.
  const rotation = ((((p.rotation + degrees + 180) % 360) + 360) % 360) - 180
  return movePhoto({ ...p, rotation }, x - p.x, y - p.y)
}

/** Put the whole photo in a box, in the middle, with no turn. */
export function fitPhoto<P extends Placement>(p: P, size: { widthPx: number; heightPx: number }, box: Box): P {
  const mmPerPx = clamp(Math.max(box.width / size.widthPx, box.height / size.heightPx), MIN_SCALE, MAX_SCALE)
  return {
    ...p,
    mmPerPx,
    rotation: 0,
    x: box.x + (box.width - size.widthPx * mmPerPx) / 2,
    y: box.y + (box.height - size.heightPx * mmPerPx) / 2,
  }
}

/** The values to save: whole millimetres, and no long fractions. */
export function roundPlacement(p: Placement): Placement {
  const to = (v: number, digits: number) => Number(v.toFixed(digits))
  return { x: Math.round(p.x), y: Math.round(p.y), mmPerPx: to(p.mmPerPx, 4), rotation: to(p.rotation, 2), opacity: to(p.opacity, 2) }
}

/** One step of a drag with one or two fingers, in pixels of the screen. */
export interface Step {
  dx: number
  dy: number
  scale: number
  turn: number
  /** The middle of the fingers after the step. */
  centre: Point
}

/** Compare the fingers with where they were. Null when a finger went down or up. */
export function gestureStep(before: Point[], now: Point[]): Step | null {
  const count = Math.min(now.length, 2)
  if (count === 0 || Math.min(before.length, 2) !== count) return null
  if (count === 1) return { dx: now[0][0] - before[0][0], dy: now[0][1] - before[0][1], scale: 1, turn: 0, centre: now[0] }
  const middle = ([a, b]: Point[]): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const length = ([a, b]: Point[]) => Math.hypot(b[0] - a[0], b[1] - a[1])
  const angle = ([a, b]: Point[]) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  const [m0, m1] = [middle(before), middle(now)]
  const l0 = length(before)
  // The short way around, so that a step over 180 degrees does not spin the photo.
  const turn = ((((angle(now) - angle(before) + 180) % 360) + 360) % 360) - 180
  return { dx: m1[0] - m0[0], dy: m1[1] - m0[1], scale: l0 > 0 ? length(now) / l0 : 1, turn, centre: m1 }
}

/** The box of a drawing from the server, from its viewBox. */
export function drawingBox(svg: string): Box | null {
  const values = /\bviewBox="([^"]+)"/.exec(svg)?.[1].trim().split(/\s+/).map(Number)
  if (!values || values.length !== 4 || !values.every(Number.isFinite)) return null
  const [x, y, width, height] = values
  return width > 0 && height > 0 ? { x, y, width, height } : null
}

/** The photo in a drawing from the server, as a data URL. */
export function drawingPhoto(svg: string): string | null {
  return /<image href="(data:[^"]+)"/.exec(svg)?.[1] ?? null
}

/** The drawing with no white background, so that the photo shows through it. */
export function clearBackground(svg: string): string {
  return svg.replace(/(<svg[^>]*>)<rect [^>]*\/>/, '$1')
}
