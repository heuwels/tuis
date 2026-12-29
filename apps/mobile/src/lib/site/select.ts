// Which feature is under a finger on the drawing, and words for a move. Pure,
// so that the unit tests can import it.
import { bounds, insidePolygon, polygonArea, shapeDistance, shapeOf, type Feature, type Geometry, type Point } from './geometry'

/** The size of one unit of text in millimetres, as in renderSite(). */
export function textUnit(features: Feature[], zoom: number): number {
  const b = bounds(features.map((f) => f.geometry))
  return (b ? Math.max(b.maxX - b.minX, b.maxY - b.minY, 1000) : 10_000) / 500 / zoom
}

/** Is the point on the name of a point or a line? renderSite() draws it outside the shape. */
function onLabel(f: Feature, p: Point, u: number): boolean {
  const g = f.geometry
  if (!f.name || f.kind === 'wall') return false
  let at: Point
  if (g.type === 'point') at = f.kind === 'label' ? g.at : [g.at[0], g.at[1] - (g.radius ?? (f.kind === 'tree' ? 1500 : 3.5 * u)) - 8 * u]
  else if (g.type === 'line') at = g.points[Math.floor(g.points.length / 2)]
  else return false
  return Math.abs(p[0] - at[0]) <= f.name.length * 2.8 * u && Math.abs(p[1] - at[1]) <= 7 * u
}

/**
 * The feature at a point of the site, or null. The smallest thing wins, so a
 * tap on a room selects the room and not the house. `reach` is how far a
 * finger can be from a thin shape, in millimetres.
 */
export function featureAt(features: Feature[], p: Point, reach: number, u = 0): Feature | null {
  const hosts = new Map(features.map((f) => [f.key, f.geometry]))
  let best: { feature: Feature; rank: number; size: number } | null = null
  for (const f of features) {
    const g = f.geometry
    const shape = shapeOf(g, g.type === 'opening' ? hosts.get(g.host) : undefined)
    if (!shape) continue
    const spot = { segments: [], points: [p] }
    let rank: number | null = null
    let size = 0
    if (g.type === 'polygon') {
      // The boundary is around everything, so only its edge counts, and last.
      if (f.kind === 'boundary') {
        if (shapeDistance({ ...shape, polygon: undefined }, spot) <= reach) rank = 4
      } else if (insidePolygon(p, g.points)) {
        rank = 3
        size = polygonArea(g.points)
      }
    } else if (g.type === 'point') {
      const radius = g.radius ?? (f.kind === 'tree' ? 1500 : 0)
      const d = Math.hypot(p[0] - g.at[0], p[1] - g.at[1])
      if (d <= reach) [rank, size] = [0, d]
      else if (d <= radius) [rank, size] = [3, Math.PI * radius * radius]
    } else {
      const d = shapeDistance(shape, spot)
      if (d <= reach) [rank, size] = [g.type === 'opening' ? 0 : 2, d]
    }
    if ((rank === null || rank > 1) && u > 0 && onLabel(f, p, u)) [rank, size] = [1, 0]
    if (rank !== null && (!best || rank < best.rank || (rank === best.rank && size < best.size))) best = { feature: f, rank, size }
  }
  return best?.feature ?? null
}

/** The features that go when a feature goes: its children and the openings on it. */
export function dependentsOf(features: Feature[], key: string): Feature[] {
  const keys = new Set([key])
  for (let size = 0; size !== keys.size; ) {
    size = keys.size
    for (const f of features) if ((f.parent && keys.has(f.parent)) || (f.geometry.type === 'opening' && keys.has(f.geometry.host))) keys.add(f.key)
  }
  keys.delete(key)
  return features.filter((f) => keys.has(f.key))
}

const metres = (mm: number) => `${(Math.abs(mm) / 1000).toFixed(2)} m`

/** For example "0.50 m right, 1.20 m down". Null when it did not move. */
export function moveText(before: Geometry, after: Geometry): string | null {
  if (before.type === 'opening' || after.type === 'opening') {
    const by = before.type === 'opening' && after.type === 'opening' ? after.offset - before.offset : 0
    return by ? `${metres(by)} along` : null
  }
  const first = (g: typeof before): Point => (g.type === 'point' ? g.at : g.points[0])
  const [a, b] = [first(before), first(after)]
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  return [dx && `${metres(dx)} ${dx > 0 ? 'right' : 'left'}`, dy && `${metres(dy)} ${dy > 0 ? 'down' : 'up'}`].filter(Boolean).join(', ') || null
}
