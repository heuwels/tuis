// Sample data and routes for the site plan and the inventory. See
// src/demo/areas.ts. The routes follow src/app/api/households/[householdId]/
// {sites,inventory} of the Tuis server. The demo draws with a copy of the
// server's drawing code (src/lib/site), so the drawing is the same.
import { ApiError } from '@/api/http'
import type { InventoryItem } from '@/api/inventory'
import type { Task } from '@/api/types'
import { addDays } from '@/lib/dates'
import { ACCURACIES, metricsOf, moveFeature, parseFeature, type Feature } from '@/lib/site/geometry'
import { renderSite, type Proposal } from '@/lib/site/render'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'
import type { DemoDb } from './server'

export const DEMO_SITE_ID = 1

interface SiteRow {
  id: number
  householdId: number
  propertyId: number | null
  name: string
  northDeg: number | null
  backdrop: { key: string; url: string; href: string; x: number; y: number; mmPerPx: number; widthPx: number; heightPx: number; rotation: number; opacity: number } | null
  features: Feature[]
  createdAt: string | null
  updatedAt: string | null
}

export interface SiteState {
  sites: SiteRow[]
  history: { id: number; siteId: number; reason: string; createdAt: string; snapshot: Pick<SiteRow, 'name' | 'northDeg' | 'backdrop' | 'features'> }[]
  inventory: InventoryItem[]
}

const f = (raw: Record<string, unknown>) => parseFeature(raw, 'demo')

/** A 15 × 40 m block with a house at the front and a yard at the back. */
export const DEMO_FEATURES: Feature[] = [
  f({ key: 'block', kind: 'boundary', name: 'Block', accuracy: 'measured', geometry: { points: [[0, 0], [15000, 0], [15000, 40000], [0, 40000]] } }),
  f({ key: 'lawn', kind: 'surface', name: 'Lawn', props: { material: 'lawn' }, accuracy: 'traced', geometry: { points: [[500, 23000], [14500, 23000], [14500, 39500], [500, 39500]] } }),
  f({ key: 'driveway', kind: 'surface', name: 'Driveway', props: { material: 'concrete' }, accuracy: 'traced', geometry: { points: [[11500, 0], [14500, 0], [14500, 15000], [11500, 15000]] } }),
  f({ key: 'house', kind: 'building', name: 'House', accuracy: 'measured', geometry: { points: [[1500, 6000], [11000, 6000], [11000, 20000], [1500, 20000]] } }),
  f({ key: 'garage', kind: 'room', name: 'Garage', parent: 'house', accuracy: 'measured', geometry: { points: [[7000, 6000], [11000, 6000], [11000, 12000], [7000, 12000]] } }),
  f({ key: 'kitchen', kind: 'room', name: 'Kitchen', parent: 'house', accuracy: 'measured', geometry: { points: [[1500, 15000], [6000, 15000], [6000, 20000], [1500, 20000]] } }),
  f({ key: 'back-door', kind: 'door', parent: 'house', geometry: { host: 'house', offset: 30500, width: 900 } }),
  f({ key: 'deck', kind: 'surface', name: 'Deck', props: { material: 'deck' }, accuracy: 'measured', geometry: { points: [[1500, 20000], [6000, 20000], [6000, 23000], [1500, 23000]] } }),
  f({ key: 'shed', kind: 'building', name: 'Shed', accuracy: 'guessed', geometry: { points: [[6500, 26500], [8900, 26500], [8900, 28300], [6500, 28300]] } }),
  f({ key: 'veg-bed', kind: 'surface', name: 'Vegie bed', props: { material: 'garden' }, accuracy: 'traced', geometry: { points: [[1000, 33000], [5000, 33000], [5000, 35000], [1000, 35000]] } }),
  f({ key: 'back-fence', kind: 'fence', name: 'Back fence', accuracy: 'traced', geometry: { points: [[0, 40000], [15000, 40000]] } }),
  f({ key: 'side-fence', kind: 'fence', accuracy: 'traced', geometry: { points: [[15000, 15000], [15000, 40000]] } }),
  f({ key: 'side-gate', kind: 'gate', geometry: { host: 'side-fence', offset: 500, width: 1000 } }),
  f({ key: 'gum', kind: 'tree', name: 'Gum tree', accuracy: 'guessed', geometry: { at: [12500, 35500], radius: 2500 } }),
  f({ key: 'tap', kind: 'fixture', name: 'Tap', accuracy: 'measured', geometry: { at: [11300, 21000] } }),
  f({ key: 'water-main', kind: 'service', name: 'Water', props: { service: 'water' }, accuracy: 'guessed', geometry: { points: [[13000, 0], [13000, 21000], [11300, 21000]] } }),
]

/** The changes of the sample project: a patio, and the shed in the corner. */
export const DEMO_PROPOSAL = {
  siteId: DEMO_SITE_ID,
  add: [
    f({ key: 'patio', kind: 'surface', name: 'Patio', props: { material: 'paving' }, geometry: { points: [[6000, 20000], [10000, 20000], [10000, 23000], [6000, 23000]] } }),
    f({ key: 'shed', kind: 'building', name: 'Shed', accuracy: 'guessed', geometry: { points: [[500, 37700], [2900, 37700], [2900, 39500], [500, 39500]] } }),
  ],
  remove: [] as string[],
}

function seed(): SiteState {
  const stamp = new Date().toISOString()
  const item = (id: number, name: string, category: string, featureKey: string | null, spot: string | null, quantity: number | null = null): InventoryItem => ({
    id,
    householdId: 1,
    name,
    category,
    quantity,
    unit: null,
    siteId: featureKey ? DEMO_SITE_ID : null,
    featureKey,
    spot,
    notes: null,
    place: null,
    createdAt: stamp,
    updatedAt: stamp,
  })
  return {
    sites: [{ id: DEMO_SITE_ID, householdId: 1, propertyId: null, name: '12 Wattle St', northDeg: 20, backdrop: null, features: DEMO_FEATURES.map((x) => structuredClone(x)), createdAt: stamp, updatedAt: stamp }],
    history: [],
    inventory: [
      item(901, 'Cordless drill', 'Tools', 'garage', 'Shelf 2'),
      item(902, 'Spade', 'Garden', 'shed', 'On the wall'),
      item(903, 'Wheelbarrow', 'Garden', 'shed', null),
      item(904, 'Spirit level 1200 mm', 'Tools', 'garage', 'Shelf 2'),
      item(905, 'Camping chairs', 'Camping', 'garage', 'Top shelf', 4),
      item(906, 'Fire blanket', 'Safety', 'kitchen', 'Next to the stove'),
    ],
  }
}

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

const metres = (f: Feature) => ({ ...f, metrics: metricsOf(f.geometry) })

function header(s: SiteRow) {
  const { href: _href, ...backdrop } = s.backdrop ?? ({} as NonNullable<SiteRow['backdrop']>)
  void _href
  return { id: s.id, householdId: s.householdId, propertyId: s.propertyId, name: s.name, northDeg: s.northDeg, backdrop: s.backdrop ? backdrop : null, createdAt: s.createdAt, updatedAt: s.updatedAt }
}

function placeName(state: SiteState, siteId: number | null, key: string | null): string | null {
  if (!siteId || !key) return null
  const feature = state.sites.find((s) => s.id === siteId)?.features.find((x) => x.key === key)
  return feature ? (feature.name ?? feature.key) : null
}

const view = (state: SiteState, i: InventoryItem): InventoryItem => ({ ...i, place: placeName(state, i.siteId, i.featureKey) })

/** The size of a PNG or a JPEG in base64, as on the server. */
function imageSize(base64: string): { width: number; height: number; type: 'png' | 'jpeg' } | null {
  let bytes: Uint8Array
  try {
    const bin = atob(base64.slice(0, 64_000))
    bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0))
  } catch {
    return null
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const v = new DataView(bytes.buffer)
    return { width: v.getUint32(16), height: v.getUint32(20), type: 'png' }
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 9 < bytes.length) {
      if (bytes[i] !== 0xff) return null
      const m = bytes[i + 1]
      const len = (bytes[i + 2] << 8) | bytes[i + 3]
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8], type: 'jpeg' }
      i += 2 + len
    }
  }
  return null
}

interface ProjectLike {
  id: number
  householdId: number
  title: string
  proposal: { siteId: number; add: Feature[]; remove: string[] } | null
  proposalAppliedAt: string | null
}

function projectsOf(core: DemoDb) {
  return (core.areas.projects as { projects: ProjectLike[]; items: { projectId: number; kind: string; name: string; body: string | null; done: boolean; dropped: boolean; id: number; sortOrder: number }[] }) ?? { projects: [], items: [] }
}

function snapshot(state: SiteState, s: SiteRow, reason: string, now: string, id: number) {
  state.history.unshift({ id, siteId: s.id, reason, createdAt: now, snapshot: structuredClone({ name: s.name, northDeg: s.northDeg, backdrop: s.backdrop, features: s.features }) })
}

function handleSites(state: SiteState, req: DemoRequest, core: DemoDb, hid: number) {
  const { method, parts, body } = req
  const sid = parts[3] ? Number(parts[3]) : null
  const find = () => state.sites.find((s) => s.id === sid && s.householdId === hid) ?? notFound('Site')
  const route = `${method} ${parts.slice(2).map((p, i) => (i === 1 ? ':id' : i === 3 && parts[4] === 'features' ? ':key' : /^\d+$/.test(p) ? ':id' : p)).join('/')}`
  const touch = (s: SiteRow) => (s.updatedAt = req.now())

  switch (route) {
    case 'GET sites':
      return state.sites.filter((s) => s.householdId === hid).map((s) => ({ ...header(s), features: s.features.length }))
    case 'POST sites': {
      const name = typeof body?.name === 'string' ? body.name.trim() : ''
      if (!name) throw new ApiError(400, 'name must be text of 1 to 100 characters')
      const s: SiteRow = { id: req.id(), householdId: hid, propertyId: null, name, northDeg: body.northDeg ?? null, backdrop: null, features: [], createdAt: req.now(), updatedAt: req.now() }
      state.sites.push(s)
      return { ...header(s), features: [] }
    }
    case 'GET sites/:id': {
      const s = find()
      return { ...header(s), features: s.features.map(metres) }
    }
    case 'PATCH sites/:id': {
      const s = find()
      if (body?.name !== undefined) s.name = String(body.name).trim() || s.name
      if (body?.northDeg !== undefined) s.northDeg = body.northDeg === null ? null : ((Number(body.northDeg) % 360) + 360) % 360
      touch(s)
      return { site: { ...header(s), features: s.features.map(metres) } }
    }
    case 'DELETE sites/:id': {
      const s = find()
      state.sites = state.sites.filter((x) => x !== s)
      return { success: true }
    }
    case 'GET sites/:id/render': {
      const s = find()
      let proposal: Proposal | null = null
      const pid = Number(req.params.get('project') ?? 0)
      if (pid) {
        const p = projectsOf(core).projects.find((x) => x.id === pid && x.householdId === hid) ?? notFound('Project')
        if (p.proposal && p.proposal.siteId === s.id && !p.proposalAppliedAt) proposal = { add: p.proposal.add, remove: p.proposal.remove }
      }
      const backdrop = req.params.get('backdrop') === '1' && s.backdrop ? s.backdrop : null
      const zoom = Number(req.params.get('zoom')) || 1
      return renderSite(s.features, { name: s.name, northDeg: s.northDeg, proposal, backdrop, outline: req.params.get('outline') === '1', zoom })
    }
    case 'PATCH sites/:id/features/:key': {
      const s = find()
      const feature = s.features.find((x) => x.key === parts[5]) ?? notFound('Feature')
      if (body?.accuracy !== undefined && !(ACCURACIES as readonly string[]).includes(body.accuracy)) throw new ApiError(400, 'accuracy must be measured, traced or guessed')
      if (body?.move !== undefined && feature.kind === 'boundary') throw new ApiError(400, 'The boundary cannot move')
      const moved = Array.isArray(body?.move) ? moveFeature(s.features, feature.key, Number(body.move[0]), Number(body.move[1])) : []
      const only = moved.length > 0 && Object.keys(body ?? {}).length === 1
      snapshot(state, s, `${only ? 'Move' : 'Change'} ${feature.key} in the app`, req.now(), req.id())
      for (const m of moved) s.features.find((x) => x.key === m.key)!.geometry = m.geometry
      if (body?.name !== undefined) feature.name = body.name ? String(body.name).trim() || null : null
      if (body?.notes !== undefined) feature.notes = body.notes ? String(body.notes).trim() || null : null
      if (body?.accuracy !== undefined) feature.accuracy = body.accuracy
      touch(s)
      return feature
    }
    case 'DELETE sites/:id/features/:key': {
      const s = find()
      const key = parts[5]
      if (!s.features.some((x) => x.key === key)) notFound('Feature')
      const remove = new Set([key])
      let grew = true
      while (grew) {
        grew = false
        for (const x of s.features) {
          if (remove.has(x.key)) continue
          if ((x.parent && remove.has(x.parent)) || (x.geometry.type === 'opening' && remove.has(x.geometry.host))) {
            remove.add(x.key)
            grew = true
          }
        }
      }
      snapshot(state, s, `Delete ${[...remove].join(', ')}`, req.now(), req.id())
      s.features = s.features.filter((x) => !remove.has(x.key))
      touch(s)
      return { deleted: [...remove] }
    }
    case 'PUT sites/:id/backdrop': {
      const s = find()
      let image = s.backdrop ? { href: s.backdrop.href, widthPx: s.backdrop.widthPx, heightPx: s.backdrop.heightPx, key: s.backdrop.key } : null
      if (typeof body?.imageBase64 === 'string') {
        const clean = body.imageBase64.replace(/^data:[^,]*,/, '')
        const size = imageSize(clean)
        if (!size) throw new ApiError(400, 'The photo must be a PNG or a JPEG')
        image = { href: `data:image/${size.type};base64,${clean}`, widthPx: size.width, heightPx: size.height, key: `sites/demo-${req.id()}.${size.type === 'png' ? 'png' : 'jpg'}` }
      }
      if (!image) throw new ApiError(400, 'Send imageBase64 first')
      // Make a new photo as wide as the block, so that it shows at once.
      const boundary = s.features.find((x) => x.kind === 'boundary' && x.geometry.type === 'polygon')
      const blockWidth = boundary && boundary.geometry.type === 'polygon' ? Math.max(...boundary.geometry.points.map((p) => p[0])) - Math.min(...boundary.geometry.points.map((p) => p[0])) : 20_000
      snapshot(state, s, typeof body?.imageBase64 === 'string' ? 'New photo under the drawing' : 'Move the photo', req.now(), req.id())
      s.backdrop = {
        ...image,
        url: image.href,
        x: body?.x ?? s.backdrop?.x ?? 0,
        y: body?.y ?? s.backdrop?.y ?? 0,
        mmPerPx: body?.mmPerPx ?? s.backdrop?.mmPerPx ?? blockWidth / image.widthPx,
        rotation: body?.rotation ?? s.backdrop?.rotation ?? 0,
        opacity: body?.opacity ?? s.backdrop?.opacity ?? 0.6,
      }
      touch(s)
      const { href: _h, url: _u, ...meta } = s.backdrop
      void _h
      void _u
      return meta
    }
    case 'DELETE sites/:id/backdrop': {
      const s = find()
      snapshot(state, s, 'Remove the photo', req.now(), req.id())
      s.backdrop = null
      touch(s)
      return true
    }
    case 'GET sites/:id/history': {
      const s = find()
      return state.history.filter((h) => h.siteId === s.id).map((h) => ({ id: h.id, reason: h.reason, createdAt: h.createdAt, features: h.snapshot.features.length }))
    }
    case 'POST sites/:id/history/:id': {
      const s = find()
      const h = state.history.find((x) => x.siteId === s.id && x.id === Number(parts[5])) ?? notFound('History entry')
      snapshot(state, s, `Before the undo to ${h.createdAt}`, req.now(), req.id())
      Object.assign(s, structuredClone(h.snapshot))
      touch(s)
      return { features: s.features.length }
    }
  }
  return NO_ROUTE
}

function handleInventory(state: SiteState, req: DemoRequest, hid: number) {
  const { method, parts, body } = req
  const iid = parts[3] ? Number(parts[3]) : null
  const find = () => state.inventory.find((i) => i.id === iid && i.householdId === hid) ?? notFound('Item')
  const values = () => {
    const out: Partial<InventoryItem> = {}
    for (const k of ['name', 'category', 'unit', 'spot', 'notes'] as const) if (body?.[k] !== undefined) (out as Record<string, unknown>)[k] = body[k] === null ? null : String(body[k]).trim() || null
    if (body?.quantity !== undefined) out.quantity = body.quantity === null ? null : Number(body.quantity)
    if (body?.siteId !== undefined || body?.featureKey !== undefined) {
      const siteId = body.siteId ?? null
      const featureKey = body.featureKey ?? null
      if (siteId !== null) {
        const site = state.sites.find((s) => s.id === siteId && s.householdId === hid) ?? notFound('Site')
        if (featureKey !== null && !site.features.some((x) => x.key === featureKey)) throw new ApiError(400, `"${featureKey}" is not in site ${siteId}`)
      }
      out.siteId = siteId
      out.featureKey = featureKey
    }
    return out
  }
  switch (`${method} ${iid ? 'inventory/:id' : 'inventory'}`) {
    case 'GET inventory': {
      const q = req.params.get('q')?.trim().toLowerCase()
      const list = state.inventory.filter((i) => i.householdId === hid).map((i) => view(state, i)).sort((a, b) => a.name.localeCompare(b.name))
      return q ? list.filter((i) => [i.name, i.category, i.spot, i.notes, i.place].some((v) => v?.toLowerCase().includes(q))) : list
    }
    case 'POST inventory': {
      const v = values()
      if (!v.name) throw new ApiError(400, 'name is required')
      const stamp = req.now()
      const item: InventoryItem = { id: req.id(), householdId: hid, name: v.name, category: null, quantity: null, unit: null, siteId: null, featureKey: null, spot: null, notes: null, place: null, createdAt: stamp, updatedAt: stamp, ...v }
      state.inventory.push(item)
      return view(state, item)
    }
    case 'GET inventory/:id':
      return view(state, find())
    case 'PATCH inventory/:id': {
      const item = find()
      const v = values()
      if ('name' in v && !v.name) throw new ApiError(400, 'name cannot be empty')
      Object.assign(item, v, { updatedAt: req.now() })
      return view(state, item)
    }
    case 'DELETE inventory/:id': {
      const item = find()
      state.inventory = state.inventory.filter((x) => x !== item)
      return { success: true }
    }
  }
  return NO_ROUTE
}

/** The two project routes that touch the site and the chores. */
function handleProjectExtras(state: SiteState, req: DemoRequest, core: DemoDb, hid: number) {
  const { method, parts, body } = req
  if (parts[2] !== 'projects' || method !== 'POST' || parts.length !== 5) return NO_ROUTE
  const pid = Number(parts[3])
  const projects = projectsOf(core)
  const p = projects.projects.find((x) => x.id === pid && x.householdId === hid) ?? notFound('Project')
  if (parts[4] === 'site') {
    const proposal = p.proposal
    if (!proposal) throw new ApiError(400, 'The project has no changes to the site plan')
    if (p.proposalAppliedAt) throw new ApiError(409, 'The changes are in the site plan already')
    const s = state.sites.find((x) => x.id === proposal.siteId && x.householdId === hid) ?? notFound('Site')
    snapshot(state, s, `Project: ${p.title}`, req.now(), req.id())
    const remove = new Set(proposal.remove)
    const addKeys = new Set(proposal.add.map((x) => x.key))
    const existing = new Set(s.features.map((x) => x.key))
    s.features = [...s.features.filter((x) => !remove.has(x.key) && !addKeys.has(x.key)), ...structuredClone(proposal.add)]
    p.proposalAppliedAt = req.now()
    s.updatedAt = req.now()
    return { siteId: s.id, added: [...addKeys], removed: [...remove].filter((k) => existing.has(k)) }
  }
  if (parts[4] === 'chores') {
    let steps = projects.items.filter((i) => i.projectId === p.id && i.kind === 'step' && !i.dropped)
    steps = Array.isArray(body?.itemIds) ? steps.filter((i) => body.itemIds.includes(i.id)) : steps.filter((i) => !i.done)
    steps.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    if (steps.length === 0) throw new ApiError(400, 'The project has no open steps')
    const area = p.title.slice(0, 100)
    const start = body?.startDate ?? req.today
    const created: { id: number; name: string; nextDue: string }[] = []
    const skipped: string[] = []
    let day = 0
    for (const step of steps) {
      if (core.tasks.some((t) => t.householdId === hid && t.area === area && t.name === step.name)) {
        skipped.push(step.name)
        continue
      }
      const nextDue = addDays(start, body?.spread === true ? day++ : 0)
      const task: Task = {
        id: req.id(),
        name: step.name,
        area,
        frequency: 'once',
        assignedDay: null,
        season: null,
        notes: `Project: ${p.title}`,
        extendedNotes: step.body,
        assignedTo: body?.assignedTo ?? null,
        applianceId: null,
        householdId: hid,
        lastCompleted: null,
        nextDue,
        createdAt: req.now(),
        updatedAt: req.now(),
      }
      core.tasks.push(task)
      created.push({ id: task.id, name: task.name, nextDue })
    }
    return { created, skipped }
  }
  return NO_ROUTE
}

function handle(state: SiteState, req: DemoRequest, core: DemoDb) {
  const { parts } = req
  if (parts[0] !== 'households') return NO_ROUTE
  const hid = Number(parts[1])
  if (parts[2] === 'sites') return handleSites(state, req, core, hid)
  if (parts[2] === 'inventory') return handleInventory(state, req, hid)
  return handleProjectExtras(state, req, core, hid)
}

export const site = defineArea<SiteState>({ key: 'site', seed, handle })
