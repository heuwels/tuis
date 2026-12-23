import { beforeEach, describe, expect, it } from 'vitest'
import type { ProjectDetail, ProjectItem, ProjectSummary } from '@/api/projects'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'
import { boldRuns, price, bySection, costBySection, draftFrom, itemCost, itemPayload, parseMarkdown, quantityText, shoppingItems, svgAspect, timelineBars, totalsOf } from '@/lib/projects'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const get = <T>(url: string) => handle(db, 'GET', url, undefined) as T
const item = (values: Partial<ProjectItem>): ProjectItem => ({
  id: 1,
  kind: 'material',
  key: null,
  origin: 'claude',
  section: null,
  name: 'x',
  body: null,
  quantity: null,
  unit: null,
  unitPrice: null,
  cost: null,
  supplier: null,
  url: null,
  priceDate: null,
  source: null,
  diagramKey: null,
  duration: null,
  vendorId: null,
  edited: [],
  done: false,
  doneAt: null,
  doneBy: null,
  dropped: false,
  removed: false,
  ...values,
})

describe('costs', () => {
  it('works out the cost of an item as the server does', () => {
    expect(itemCost(item({ quantity: 3, unitPrice: 1.1 }))).toBe(3.3)
    expect(itemCost(item({ unitPrice: 20 }))).toBe(20)
    expect(itemCost(item({ kind: 'equipment', source: 'owned', unitPrice: 50 }))).toBe(0)
    expect(itemCost(item({ kind: 'equipment', source: 'hire', unitPrice: 50 }))).toBe(50)
    expect(itemCost(item({ kind: 'step', unitPrice: 5 }))).toBeNull()
  })

  it('adds up the totals, and leaves out dropped items', () => {
    const t = totalsOf([
      item({ cost: 100, done: true }),
      item({ cost: 50 }),
      item({ cost: null }),
      item({ kind: 'equipment', cost: 95 }),
      item({ cost: 999, dropped: true }),
      item({ kind: 'step', done: true }),
      item({ kind: 'step' }),
      item({ kind: 'question' }),
      item({ kind: 'question', done: true }),
    ])
    expect(t).toEqual({ materials: 150, equipment: 95, total: 245, spent: 100, unpriced: 1, steps: 2, stepsDone: 1, openQuestions: 1 })
  })

  it('groups the cost by section, most first', () => {
    expect(
      costBySection([
        item({ section: 'Base', cost: 120 }),
        item({ section: 'Paving', cost: 500 }),
        item({ section: 'Base', cost: 30 }),
        item({ cost: 10 }),
        item({ kind: 'equipment', cost: 95 }),
        item({ kind: 'equipment', cost: 0 }),
        item({ section: 'Gone', cost: 1000, dropped: true }),
      ]),
    ).toEqual([
      { label: 'Paving', value: 500 },
      { label: 'Base', value: 150 },
      { label: 'Equipment', value: 95 },
      { label: 'Other', value: 10 },
    ])
  })

  it('writes whole dollars, or dollars and cents', () => {
    expect(price(126)).toBe('$126')
    expect(price(552.5)).toBe('$552.50')
  })

  it('writes the quantity with its unit', () => {
    expect(quantityText(item({ quantity: 75, unit: 'each' }))).toBe('75 each')
    expect(quantityText(item({ quantity: 1.555, unit: 'tonne' }))).toBe('1.56 tonne')
    expect(quantityText(item({ quantity: 2 }))).toBe('2')
    expect(quantityText(item({}))).toBe('')
  })

  it('keeps the sections in the order of the plan', () => {
    const groups = bySection([item({ id: 1, section: 'A' }), item({ id: 2, section: 'B' }), item({ id: 3, section: 'A' })])
    expect(groups.map((g) => [g.title, g.items.map((i) => i.id)])).toEqual([
      ['A', [1, 3]],
      ['B', [2]],
    ])
  })
})

describe('shopping', () => {
  const equipment = (id: number, values: Partial<ProjectItem>) => item({ id, kind: 'equipment', ...values })

  it('offers the materials and the equipment, and chooses only the items to buy', () => {
    const result = shoppingItems({
      materials: [item({ id: 1 })],
      equipment: [equipment(2, { source: 'buy' }), equipment(3, { source: 'hire' }), equipment(4, { source: 'borrow' }), equipment(5, { source: 'owned' }), equipment(6, { source: null })],
    })
    expect(result.materials.map((i) => i.id)).toEqual([1])
    expect(result.equipment.map((i) => i.id)).toEqual([2, 3, 4, 6])
    expect(result.chosen).toEqual([1, 2, 6])
  })

  it('leaves out the items that are ticked, dropped or removed', () => {
    const result = shoppingItems({
      materials: [item({ id: 1, done: true }), item({ id: 2, dropped: true })],
      equipment: [equipment(3, { source: 'buy', done: true }), equipment(4, { source: 'buy', removed: true })],
    })
    expect(result).toEqual({ materials: [], equipment: [], chosen: [] })
  })
})

describe('markdown', () => {
  it('reads headings, paragraphs and lists', () => {
    expect(parseMarkdown('# Goal\nLay a patio.\nOutside the back door.\n\n- Pavers\n- Sand\n\n1. Dig\n2. Lay')).toEqual([
      { type: 'heading', text: 'Goal' },
      { type: 'paragraph', text: 'Lay a patio. Outside the back door.' },
      { type: 'list', ordered: false, items: ['Pavers', 'Sand'] },
      { type: 'list', ordered: true, items: ['Dig', 'Lay'] },
    ])
    expect(parseMarkdown(null)).toEqual([])
  })

  it('splits bold text', () => {
    expect(boldRuns('Dig **165 mm** deep')).toEqual([
      { text: 'Dig ', bold: false },
      { text: '165 mm', bold: true },
      { text: ' deep', bold: false },
    ])
  })
})

describe('diagrams', () => {
  it('reads the shape of an SVG', () => {
    expect(svgAspect('<svg viewBox="0 0 400 300">')).toBe(0.75)
    expect(svgAspect('<svg width="200" height="100">')).toBe(0.5)
    expect(svgAspect('<svg>')).toBe(0.75)
  })

  it('places the bars of a timeline', () => {
    const t = timelineBars([
      { label: 'Dig', start: '2027-01-01', end: '2027-01-02' },
      { label: 'Lay', start: '2027-01-09', end: '2027-01-10' },
    ])
    expect(t.days).toBe(10)
    expect(t.bars[0]).toMatchObject({ left: 0, width: 0.2, days: 2 })
    expect(t.bars[1]).toMatchObject({ left: 0.8, width: 0.2 })
  })
})

describe('the item form', () => {
  it('sends only the fields that changed', () => {
    const before = item({ name: 'Pavers', quantity: 75, unitPrice: 6.5, supplier: 'Bunnings' })
    const draft = { ...draftFrom(before), unitPrice: '5.90' }
    expect(itemPayload('material', draft, before)).toEqual({ fields: { unitPrice: 5.9 } })
    expect(itemPayload('material', draftFrom(before), before)).toEqual({ fields: {} })
    expect(itemPayload('material', { ...draft, quantity: '' }, before)).toEqual({ fields: { unitPrice: 5.9, quantity: null } })
  })

  it('sends every filled field for a new item', () => {
    expect(itemPayload('step', { ...draftFrom(), name: 'Dig', duration: '2 h', unitPrice: '9' })).toEqual({ fields: { name: 'Dig', section: null, duration: '2 h', body: null } })
  })

  it('checks the fields', () => {
    expect(itemPayload('material', { ...draftFrom(), name: '' })).toEqual({ error: 'Type a name.' })
    expect(itemPayload('question', { ...draftFrom(), name: ' ' })).toEqual({ error: 'Type the question.' })
    expect(itemPayload('material', { ...draftFrom(), name: 'x', unitPrice: 'cheap' })).toEqual({ error: 'Type the price as a number.' })
    expect(itemPayload('material', { ...draftFrom(), name: 'x', url: 'bunnings.com.au' })).toEqual({ error: 'A link must start with http:// or https://.' })
  })
})

describe('demo projects', () => {
  it('lists the sample project with totals that match its items', () => {
    const list = get<ProjectSummary[]>('/api/households/1/projects')
    expect(list).toHaveLength(1)
    const p = get<ProjectDetail>(`/api/households/1/projects/${list[0].id}`)
    expect(p.title).toBe('Move the shed and lay a patio')
    expect(list[0].totals).toEqual(p.totals)
    expect(p.totals.total).toBe(Math.round((85 * 6.5 + 1.8 * 85 + 0.5 * 70 + 14 * 9 + 95 + 120) * 100) / 100)
    expect(p.diagrams.map((d) => d.kind)).toEqual(['svg', 'svg', 'chart'])
    expect(get<ProjectSummary[]>('/api/households/2/projects')).toEqual([])
  })

  it('ticks an item and marks a changed field, as the server does', () => {
    const p = get<ProjectDetail>('/api/households/1/projects/1')
    const pavers = p.materials.find((m) => m.key === 'pavers')!
    let after = handle(db, 'PATCH', `/api/households/1/projects/1/items/${pavers.id}`, { done: true, userId: 1 }) as ProjectDetail
    expect(after.materials.find((m) => m.id === pavers.id)).toMatchObject({ done: true, doneBy: 1, edited: [] })
    expect(after.totals.spent).toBe(552.5)
    after = handle(db, 'PATCH', `/api/households/1/projects/1/items/${pavers.id}`, { unitPrice: 6 }) as ProjectDetail
    expect(after.materials.find((m) => m.id === pavers.id)).toMatchObject({ unitPrice: 6, cost: 510, edited: ['unitPrice'] })
  })

  it('adds and removes items', () => {
    let p = handle(db, 'POST', '/api/households/1/projects/1/items', { kind: 'material', name: 'Weed mat', quantity: 12, unitPrice: 2 }) as ProjectDetail
    const mat = p.materials.at(-1)!
    expect(mat).toMatchObject({ origin: 'user', cost: 24 })
    p = handle(db, 'DELETE', `/api/households/1/projects/1/items/${mat.id}`, undefined) as ProjectDetail
    expect(p.materials.some((m) => m.id === mat.id)).toBe(false)

    const sand = p.materials.find((m) => m.key === 'sand')!
    p = handle(db, 'DELETE', `/api/households/1/projects/1/items/${sand.id}`, undefined) as ProjectDetail
    expect(p.materials.find((m) => m.id === sand.id)).toMatchObject({ removed: true, dropped: true })
    p = handle(db, 'PATCH', `/api/households/1/projects/1/items/${sand.id}`, { restore: true }) as ProjectDetail
    expect(p.materials.find((m) => m.id === sand.id)).toMatchObject({ removed: false, dropped: false })
  })

  it('creates, changes and deletes a project', () => {
    expect(() => handle(db, 'POST', '/api/households/1/projects', { title: ' ' })).toThrow('title is required')
    const { id } = handle(db, 'POST', '/api/households/1/projects', { title: 'Paint the fence' }) as { id: number }
    const p = handle(db, 'PATCH', `/api/households/1/projects/${id}`, { status: 'in_progress', notes: 'Started' }) as ProjectDetail
    expect(p).toMatchObject({ status: 'in_progress', notes: 'Started', edited: ['status'] })
    expect(() => handle(db, 'PATCH', `/api/households/1/projects/${id}`, { status: 'nearly' })).toThrow('status')
    handle(db, 'DELETE', `/api/households/1/projects/${id}`, undefined)
    expect(() => get(`/api/households/1/projects/${id}`)).toThrow('Project not found')
  })
})
