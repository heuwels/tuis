import { describe, expect, it } from 'vitest'
import { metricsOf, parseFeature, polygonArea } from '@/lib/site/geometry'
import { byPlace, featureTitle, groupFeatures, metricsText } from '@/lib/site/labels'
import { renderSite } from '@/lib/site/render'
import { DEMO_FEATURES, DEMO_PROPOSAL } from '@/demo/site'

describe('site labels', () => {
  it('describes the sizes of a feature', () => {
    const house = parseFeature({ key: 'house', kind: 'building', geometry: { points: [[0, 0], [11000, 0], [11000, 14000], [0, 14000]] } }, 'f')
    expect(metricsText(metricsOf(house.geometry), 'building')).toBe('11 m × 14 m · 154 m² · 50 m around')
    expect(metricsText({ length: 15.3, sides: [15300] }, 'fence')).toBe('15.3 m long')
    expect(metricsText({ width: 0.9 }, 'door')).toBe('0.9 m wide')
    expect(metricsText({}, 'tree')).toBeNull()
  })

  it('names a feature with no name by its kind and key', () => {
    expect(featureTitle({ name: null, key: 'side-fence', kind: 'fence' })).toBe('Fence (side-fence)')
    expect(featureTitle({ name: 'Shed', key: 'shed', kind: 'building' })).toBe('Shed')
  })

  it('groups the features and leaves out empty groups', () => {
    const groups = groupFeatures(DEMO_FEATURES)
    expect(groups.map((g) => g.title)).toEqual(['Buildings and rooms', 'Ground', 'Walls, fences and openings', 'Trees and fixtures', 'Services'])
    expect(groups[0].features.map((f) => f.key)).toEqual(['block', 'garage', 'house', 'kitchen', 'shed'])
  })

  it('groups the inventory by place, with no place last', () => {
    const list = byPlace([
      { name: 'Tent', place: null },
      { name: 'Spade', place: 'Shed' },
      { name: 'Drill', place: 'Garage' },
      { name: 'Axe', place: 'Shed' },
    ])
    expect(list.map((g) => [g.place, g.items.map((i) => i.name)])).toEqual([
      ['Garage', ['Drill']],
      ['Shed', ['Axe', 'Spade']],
      ['No place yet', ['Tent']],
    ])
  })
})

describe('the demo site', () => {
  it('is valid, and the patio is 12 m²', () => {
    for (const f of DEMO_FEATURES) expect(() => parseFeature(f, f.key)).not.toThrow()
    const patio = DEMO_PROPOSAL.add.find((f) => f.key === 'patio')!
    expect(patio.geometry.type === 'polygon' && polygonArea(patio.geometry.points)).toBe(12_000_000)
  })

  it('draws the site with the project on top', () => {
    const { svg } = renderSite(DEMO_FEATURES, { name: '12 Wattle St', proposal: { add: DEMO_PROPOSAL.add, remove: [] } })
    expect(svg).toContain('12 Wattle St')
    expect(svg).toContain('Patio')
    expect(svg).toContain('#2f7a4f')
  })
})
