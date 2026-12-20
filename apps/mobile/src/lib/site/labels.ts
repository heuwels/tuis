// Words and groups for the site plan screens. Pure, so that the unit tests
// can import it.
import type { Accuracy, Feature, FeatureKind, Metrics } from './geometry'

export const KIND_LABELS: Record<FeatureKind, string> = {
  boundary: 'Boundary',
  building: 'Building',
  room: 'Room',
  surface: 'Surface',
  zone: 'Zone',
  wall: 'Wall',
  fence: 'Fence',
  service: 'Service',
  dimension: 'Dimension',
  door: 'Door',
  window: 'Window',
  gate: 'Gate',
  tree: 'Tree',
  fixture: 'Fixture',
  label: 'Label',
}

export const ACCURACY_LABELS: Record<Accuracy, string> = {
  measured: 'Measured',
  traced: 'Traced from a photo',
  guessed: 'Guessed',
}

export const GROUPS: { title: string; kinds: FeatureKind[] }[] = [
  { title: 'Buildings and rooms', kinds: ['boundary', 'building', 'room'] },
  { title: 'Ground', kinds: ['surface', 'zone'] },
  { title: 'Walls, fences and openings', kinds: ['wall', 'fence', 'door', 'window', 'gate'] },
  { title: 'Trees and fixtures', kinds: ['tree', 'fixture'] },
  { title: 'Services', kinds: ['service'] },
  { title: 'Notes on the drawing', kinds: ['dimension', 'label'] },
]

/** The kinds that a thing in the inventory can be in. */
export const PLACE_KINDS: FeatureKind[] = ['room', 'building', 'surface', 'zone']

export function featureTitle(f: Pick<Feature, 'name' | 'key' | 'kind'>): string {
  return f.name ?? `${KIND_LABELS[f.kind]} (${f.key})`
}

const m = (mm: number) => (mm >= 1000 ? `${Math.round(mm / 10) / 100} m` : `${Math.round(mm)} mm`)

/** The sizes of a feature in a few words, for example "154 m² · 50 m around". */
export function metricsText(metrics: Metrics, kind: FeatureKind): string | null {
  const parts: string[] = []
  if (metrics.area !== undefined && kind !== 'zone') parts.push(`${metrics.area} m²`)
  if (metrics.perimeter !== undefined) parts.push(`${metrics.perimeter} m around`)
  if (metrics.sides && metrics.area !== undefined && metrics.sides.length === 4 && metrics.sides[0] === metrics.sides[2] && metrics.sides[1] === metrics.sides[3]) {
    parts.unshift(`${m(metrics.sides[0])} × ${m(metrics.sides[1])}`)
  }
  if (metrics.length !== undefined) parts.push(`${metrics.length} m long`)
  if (metrics.width !== undefined) parts.push(`${metrics.width} m wide`)
  return parts.length ? parts.join(' · ') : null
}

/** Features in their groups, with the empty groups left out. */
export function groupFeatures<T extends Pick<Feature, 'kind' | 'name' | 'key'>>(features: T[]): { title: string; features: T[] }[] {
  return GROUPS.map((g) => ({ title: g.title, features: features.filter((f) => g.kinds.includes(f.kind)).sort((a, b) => featureTitle(a).localeCompare(featureTitle(b))) })).filter((g) => g.features.length > 0)
}

/** The inventory in groups by place, with the things that have no place last. */
export function byPlace<T extends { place: string | null; name: string }>(items: T[]): { place: string; items: T[] }[] {
  const map = new Map<string, T[]>()
  for (const i of items) {
    const key = i.place ?? ''
    map.set(key, [...(map.get(key) ?? []), i])
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
    .map(([place, list]) => ({ place: place || 'No place yet', items: list.sort((a, b) => a.name.localeCompare(b.name)) }))
}
