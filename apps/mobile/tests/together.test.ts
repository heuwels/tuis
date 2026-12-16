import { beforeEach, describe, expect, it } from 'vitest'
import type { Activity, ActivityExport } from '@/api/together'
import { activitiesToCsv, activitiesToMarkdown, checkImport, exportFilename, groupByStatus, inputFromActivity, parseImportText, parseTags, summary } from '@/components/together/logic'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const list = (query = '') => handle(db, 'GET', `/api/together${query}`, undefined) as Activity[]

describe('together demo routes', () => {
  it('lists the sample activities, newest change first', () => {
    const all = list()
    expect(all.length).toBeGreaterThan(5)
    const stamps = all.map((a) => a.updatedAt ?? '')
    expect([...stamps].sort().reverse()).toEqual(stamps)
  })

  it('filters by status, category and title', () => {
    expect(list('?status=completed').every((a) => a.status === 'completed')).toBe(true)
    expect(list('?category=dish').every((a) => a.category === 'dish')).toBe(true)
    expect(list('?q=laksa').map((a) => a.title)).toEqual(['Make laksa from scratch'])
  })

  it('creates an activity like the server, without the completion details', () => {
    const res = handle(db, 'POST', '/api/together', { title: 'Picnic', category: 'activity', status: 'completed', rating: 5, review: 'Lovely' }) as { id: number }
    const a = handle(db, 'GET', `/api/together/${res.id}`, undefined) as Activity
    expect(a).toMatchObject({ title: 'Picnic', status: 'completed', priority: 'medium', rating: null, review: null })
  })

  it('refuses an activity with no title or category', () => {
    expect(() => handle(db, 'POST', '/api/together', { title: 'Picnic' })).toThrow('Title and category are required')
  })

  it('replaces every field on PUT and keeps the tags', () => {
    const a = list()[0]
    handle(db, 'PUT', `/api/together/${a.id}`, { ...inputFromActivity(a), status: 'completed', completedDate: '2026-01-02', rating: 4, tags: ['beach'] })
    const b = handle(db, 'GET', `/api/together/${a.id}`, undefined) as Activity
    expect(b).toMatchObject({ status: 'completed', completedDate: '2026-01-02', rating: 4, title: a.title, location: a.location })
    expect(parseTags(b.tags)).toEqual(['beach'])
    handle(db, 'PUT', `/api/together/${a.id}`, { title: 'Bare', category: 'film' })
    expect(handle(db, 'GET', `/api/together/${a.id}`, undefined)).toMatchObject({ status: 'wishlist', priority: 'medium', location: null, tags: null })
  })

  it('deletes an activity and then reports 404', () => {
    const a = list()[0]
    handle(db, 'DELETE', `/api/together/${a.id}`, undefined)
    expect(() => handle(db, 'GET', `/api/together/${a.id}`, undefined)).toThrow('Activity not found')
    expect(() => handle(db, 'DELETE', `/api/together/${a.id}`, undefined)).toThrow('Activity not found')
  })

  it('exports JSON that imports again', () => {
    const data = handle(db, 'GET', '/api/together/export?format=json', undefined) as ActivityExport
    expect(data.version).toBe('1.0')
    const before = list().length
    const res = handle(db, 'POST', '/api/together/import', data) as { imported: number }
    expect(res.imported).toBe(before)
    expect(list().length).toBe(before * 2)
  })

  it('imports a plain array and refuses bad items', () => {
    expect(handle(db, 'POST', '/api/together/import', [{ title: 'Film night', category: 'film', tags: 'cosy' }])).toMatchObject({ imported: 1 })
    expect(parseTags(list('?q=Film night')[0].tags)).toEqual(['cosy'])
    expect(() => handle(db, 'POST', '/api/together/import', [{ title: 'x', category: 'nope' }])).toThrow('Validation failed')
    expect(() => handle(db, 'POST', '/api/together/import', { activities: [] })).toThrow('No activities to import')
    expect(() => handle(db, 'POST', '/api/together/import', { foo: 1 })).toThrow(/Invalid format/)
  })
})

describe('together logic', () => {
  it('checks each import item like the server', () => {
    const check = checkImport({ activities: [{ title: ' ', category: 'film', rating: 9, season: 'monsoon' }] })
    expect(check.ok).toBe(false)
    if (!check.ok) expect(check.details).toEqual(['Item 1: title is required', 'Item 1: season must be one of: any, spring, summer, fall, winter', 'Item 1: rating must be between 1 and 5'])
  })

  it('reads pasted text', () => {
    expect(parseImportText('')).toEqual({ errors: ['Paste the JSON text of an export.'] })
    expect(parseImportText('{oops')).toMatchObject({ errors: [expect.stringContaining('not valid JSON')] })
    expect(parseImportText('[{"title":"A","category":"dish"}]')).toEqual({ body: [{ title: 'A', category: 'dish' }] })
  })

  it('groups planned first and counts each status', () => {
    const all = list()
    expect(groupByStatus(all).map((g) => g.status)).toEqual(['planned', 'wishlist', 'completed'])
    const s = summary(all)
    expect(s.planned + s.wishlist + s.completed).toBe(s.total)
  })

  it('makes CSV and Markdown like the server export', () => {
    const all = list()
    const csv = activitiesToCsv(all).split('\n')
    expect(csv[0]).toBe('Title,Category,Status,Notes,URL,Location,Estimated Cost,Duration,Season,Priority,Rating,Completed Date,Review,Image URL,Created At')
    expect(csv).toHaveLength(all.length + 1)
    expect(activitiesToCsv([{ ...all[0], title: 'A "quoted", title' }])).toContain('"A ""quoted"", title"')
    const md = activitiesToMarkdown(all)
    expect(md).toMatch(/^# To-Do Together/)
    expect(md).toContain('## Dishes to Make')
    expect(md).toContain('- [x] **Sunday market in Glebe**')
    expect(md).toContain(`- **Total items:** ${all.length}`)
    expect(exportFilename('markdown', '2026-12-17')).toBe('to-do-together-2026-12-17.md')
  })
})
