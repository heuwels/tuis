import { describe, expect, it } from 'vitest'
import { AREAS, parseClosed, shownAreas, SIDE_GROUPS } from '@/lib/areas'

describe('navigation groups', () => {
  it('shows each area one time, in a group of the side bar or as Settings', () => {
    const shown = [...SIDE_GROUPS, 'app' as const].flatMap((g) => shownAreas(g, false)).map((a) => a.name)
    expect(shown).toEqual(AREAS.map((a) => a.name))
  })

  it('keeps the open area in a closed group', () => {
    expect(shownAreas('jobs', true, 'quotes').map((a) => a.name)).toEqual(['quotes'])
    expect(shownAreas('jobs', true, 'index')).toEqual([])
  })

  it('reads the closed groups and ignores a name that it does not know', () => {
    expect(parseClosed('jobs,old,house')).toEqual(['house', 'jobs'])
    expect(parseClosed(null)).toEqual([])
  })
})
