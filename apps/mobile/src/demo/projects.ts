// Sample data and routes for projects. See src/demo/areas.ts. The routes
// follow src/app/api/households/[householdId]/projects of the Tuis server.
// The demo has no push from Claude: the sample project stands in for one.
import { ApiError } from '@/api/http'
import type { ItemKind, ProjectDetail, ProjectDiagram, ProjectHeader, ProjectItem } from '@/api/projects'
import { addDays, todayIso } from '@/lib/dates'
import { estimateDays, projectsBefore } from '@/lib/schedule'
import { itemCost, PROJECT_STATUSES, totalsOf, type ProjectStatus } from '@/lib/projects'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'
import { DEMO_PROPOSAL } from './site'
import type { Feature } from '@/lib/site/geometry'

interface ProjectRow extends Omit<ProjectHeader, 'site' | 'estimatedDays'> {
  versions: { version: number; note: string | null; createdAt: string | null }[]
  /** The changes to the site plan, with the shapes. The API shows a summary. */
  proposal: { siteId: number; add: Feature[]; remove: string[] } | null
  proposalAppliedAt: string | null
}

export interface ProjectsState {
  projects: ProjectRow[]
  items: (ProjectItem & { projectId: number; sortOrder: number })[]
  diagrams: (ProjectDiagram & { projectId: number })[]
}

const ITEM_FIELDS = ['section', 'name', 'body', 'quantity', 'unit', 'unitPrice', 'supplier', 'url', 'priceDate', 'source', 'duration'] as const
const KINDS: ItemKind[] = ['material', 'equipment', 'step', 'question']

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

const SITE_PLAN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" font-family="sans-serif" font-size="11">
<rect x="0" y="0" width="400" height="300" fill="#e7efe1"/>
<rect x="0" y="0" width="400" height="70" fill="#d8d2c8" stroke="#8a8172"/>
<text x="200" y="40" text-anchor="middle" fill="#4a453d">House</text>
<rect x="120" y="70" width="160" height="120" fill="#cfc6b6" stroke="#6b6355" stroke-width="2"/>
<text x="200" y="128" text-anchor="middle" fill="#3d382f">New patio</text>
<text x="200" y="143" text-anchor="middle" fill="#3d382f">4.0 × 3.0 m</text>
<rect x="150" y="215" width="70" height="55" fill="none" stroke="#b4553b" stroke-width="2" stroke-dasharray="6 4"/>
<text x="185" y="246" text-anchor="middle" fill="#b4553b">Shed now</text>
<rect x="320" y="225" width="70" height="55" fill="#a8b89a" stroke="#4f6b45" stroke-width="2"/>
<text x="355" y="256" text-anchor="middle" fill="#2f4a28">Shed</text>
<path d="M225 240 L312 250" stroke="#4f6b45" stroke-width="2" fill="none" marker-end="url(#arrow)"/>
<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#4f6b45"/></marker></defs>
<line x1="120" y1="200" x2="280" y2="200" stroke="#3d382f"/>
<text x="200" y="213" text-anchor="middle" fill="#3d382f">4000</text>
<line x1="290" y1="70" x2="290" y2="190" stroke="#3d382f"/>
<text x="296" y="134" fill="#3d382f">3000</text>
<text x="390" y="18" text-anchor="end" fill="#4a453d">N ↑</text>
</svg>`

const CROSS_SECTION = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 170" font-family="sans-serif" font-size="11">
<rect x="20" y="30" width="300" height="20" fill="#b9b1a3" stroke="#6b6355"/>
<text x="330" y="44" fill="#3d382f">Pavers 40 mm</text>
<rect x="20" y="50" width="300" height="15" fill="#e9d9a6" stroke="#a8925a"/>
<text x="330" y="61" fill="#3d382f">Sand 25 mm</text>
<rect x="20" y="65" width="300" height="50" fill="#c9c2b5" stroke="#8a8172"/>
<text x="330" y="94" fill="#3d382f">Road base 100 mm</text>
<rect x="20" y="115" width="300" height="35" fill="#a98f6e"/>
<text x="330" y="136" fill="#3d382f">Compacted soil</text>
<text x="20" y="20" fill="#3d382f">Fall of 1:100 away from the house</text>
</svg>`

function seed(): ProjectsState {
  const today = todayIso()
  const stamp = `${addDays(today, -3)}T09:00:00.000Z`
  const project: ProjectRow = {
    id: 1,
    householdId: 1,
    title: 'Move the shed and lay a patio',
    summary:
      'Move the garden shed to the back corner. Lay a **4 × 3 m** paved patio outside the back door.\n\n- Paving on a compacted road base, with a fall away from the house\n- The shed goes on new pavers in the corner\n\nThe prices are estimates from December. Check them before you buy.',
    status: 'planning',
    budget: 2500,
    targetDate: addDays(today, 60),
    startDate: addDays(today, 7),
    durationDays: 15,
    dependsOn: [],
    notes: null,
    proposal: structuredClone(DEMO_PROPOSAL),
    proposalAppliedAt: null,
    edited: [],
    version: 2,
    createdAt: stamp,
    updatedAt: stamp,
    versions: [
      { version: 1, note: 'First plan', createdAt: stamp },
      { version: 2, note: 'Added the cross-section', createdAt: stamp },
    ],
  }
  // The boards are behind the shed, and the painting comes after the boards.
  const older = `${addDays(today, -9)}T09:00:00.000Z`
  const later = (values: Pick<ProjectRow, 'id' | 'title' | 'summary'> & Partial<ProjectRow>): ProjectRow => ({
    ...project,
    budget: null,
    targetDate: null,
    startDate: null,
    durationDays: null,
    proposal: null,
    version: 1,
    createdAt: older,
    updatedAt: older,
    versions: [{ version: 1, note: 'First plan', createdAt: older }],
    ...values,
  })
  const boards = later({ id: 2, title: 'Replace the plinth boards', summary: 'Take off the rotten boards along the back wall and fit new ones. The shed is in the way until it moves.', dependsOn: [1], targetDate: addDays(today, 21) })
  const paint = later({ id: 3, title: 'Paint the back wall', summary: 'Two coats, after the new boards are on.', dependsOn: [2], budget: 350, durationDays: 4 })
  const gutters = later({ id: 4, title: 'Clean and patch the gutters', summary: 'Before the autumn rain.', budget: 120, durationDays: 2, startDate: addDays(today, 10) })
  let n = 0
  const item = (kind: ItemKind, values: Partial<ProjectsState['items'][number]> & { name: string }): ProjectsState['items'][number] => {
    const row = {
      id: 100 + ++n,
      projectId: 1,
      sortOrder: n,
      kind,
      key: values.key ?? `${kind}-${n}`,
      origin: 'claude' as const,
      section: null,
      body: null,
      quantity: null,
      unit: null,
      unitPrice: null,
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
      cost: null,
      ...values,
    }
    return { ...row, cost: itemCost(row) }
  }
  const priced = addDays(today, -3)
  return {
    projects: [project, boards, paint, gutters],
    items: [
      item('material', { key: 'pavers', section: 'Paving', name: 'Concrete pavers 400 × 400', quantity: 85, unit: 'each', unitPrice: 6.5, supplier: 'Bunnings', priceDate: priced }),
      item('material', { key: 'road-base', section: 'Base', name: 'Road base', quantity: 1.8, unit: 'tonne', unitPrice: 85, supplier: 'Landscape yard', priceDate: priced }),
      item('material', { key: 'sand', section: 'Base', name: 'Bedding sand', quantity: 0.5, unit: 'tonne', unitPrice: 70, supplier: 'Landscape yard', priceDate: priced }),
      item('material', { key: 'edging', section: 'Paving', name: 'Edge restraint', quantity: 14, unit: 'm', unitPrice: 9 }),
      item('material', { key: 'jointing', section: 'Paving', name: 'Jointing sand', quantity: 2, unit: 'bag' }),
      item('equipment', { key: 'compactor', name: 'Plate compactor', source: 'hire', quantity: 1, unit: 'day', unitPrice: 95, supplier: 'Hire shop' }),
      item('equipment', { key: 'saw', name: 'Brick saw', source: 'hire', quantity: 1, unit: 'day', unitPrice: 120, supplier: 'Hire shop' }),
      item('equipment', { key: 'wheelbarrow', name: 'Wheelbarrow', source: 'owned' }),
      item('equipment', { key: 'level', name: 'Spirit level and string line', source: 'owned' }),
      item('step', { key: 'dbyd', section: 'Before you start', name: 'Lodge a Before You Dig Australia enquiry', body: 'Do this at least two business days before you dig. Mark the services that the plans show.', duration: '15 min' }),
      item('step', { key: 'empty-shed', section: 'Before you start', name: 'Empty the shed', duration: '2 h' }),
      item('step', { key: 'move-shed', section: 'Day 1', name: 'Move the shed to the back corner', body: 'Lay a pad of six pavers first. Take the shed apart if it does not fit through the gap.\n\n- Two people\n- Keep the screws in labelled bags', duration: 'half a day', diagramKey: 'site-plan' }),
      item('step', { key: 'excavate', section: 'Day 2', name: 'Dig out the patio area', body: 'Dig out **165 mm** below the finished level. Make a fall of 1:100 away from the house.', duration: 'full day', diagramKey: 'cross-section' }),
      item('step', { key: 'base', section: 'Day 2', name: 'Lay and compact the road base', body: 'Lay it in two layers of 50 mm. Compact each layer with the plate compactor.', duration: '3 h' }),
      item('step', { key: 'lay', section: 'Day 3', name: 'Screed the sand and lay the pavers', duration: 'full day' }),
      item('step', { key: 'finish', section: 'Day 3', name: 'Fit the edging and sweep in the jointing sand', duration: '2 h' }),
      item('material', { projectId: 2, key: 'boards', section: 'Boards', name: 'Treated pine boards 150 × 25', quantity: 24, unit: 'm', unitPrice: 9.5, supplier: 'Bunnings', priceDate: priced }),
      item('material', { projectId: 2, key: 'screws', section: 'Boards', name: 'Galvanised screws', quantity: 1, unit: 'box', unitPrice: 22, supplier: 'Bunnings', priceDate: priced }),
      item('step', { projectId: 2, key: 'remove', name: 'Take off the old boards', duration: 'half a day' }),
      item('step', { projectId: 2, key: 'fit', name: 'Cut and fit the new boards', duration: 'full day' }),
      item('question', { key: 'permit', name: 'Does the new shed position need a permit or a setback from the fence?', body: null }),
      item('question', { key: 'drain', name: 'Where does the stormwater from the patio go?', body: null }),
    ],
    diagrams: [
      { id: 201, projectId: 1, key: 'site-plan', title: 'Site plan', kind: 'svg', svg: SITE_PLAN, caption: 'The patio outside the back door, and the shed in its new corner. Sizes in mm.' },
      { id: 202, projectId: 1, key: 'cross-section', title: 'Patio cross-section', kind: 'svg', svg: CROSS_SECTION, caption: null },
      {
        id: 203,
        projectId: 1,
        key: 'schedule',
        title: 'Schedule',
        kind: 'chart',
        chart: {
          type: 'timeline',
          items: [
            { label: 'Dig enquiry', start: addDays(today, 7), end: addDays(today, 9) },
            { label: 'Move the shed', start: addDays(today, 13), end: addDays(today, 13) },
            { label: 'Base', start: addDays(today, 14), end: addDays(today, 14) },
            { label: 'Paving', start: addDays(today, 20), end: addDays(today, 21) },
          ],
        },
        caption: 'Two weekends.',
      },
    ],
  }
}

function header(state: ProjectsState, p: ProjectRow): ProjectHeader {
  const { versions: _versions, proposal, proposalAppliedAt, ...rest } = p
  const site = proposal ? { siteId: proposal.siteId, add: proposal.add.map((f) => ({ key: f.key, kind: f.kind, name: f.name })), remove: proposal.remove, appliedAt: proposalAppliedAt } : null
  const steps = state.items.filter((i) => i.projectId === p.id && i.kind === 'step' && !i.dropped)
  return { ...rest, site, estimatedDays: estimateDays(steps) }
}

function detail(state: ProjectsState, p: ProjectRow): ProjectDetail {
  const items = state.items
    .filter((i) => i.projectId === p.id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map(({ projectId: _p, sortOrder: _s, ...rest }) => ({ ...rest, cost: itemCost(rest) }))
  const byKind = (kind: ItemKind) => items.filter((i) => i.kind === kind)
  return {
    ...header(state, p),
    materials: byKind('material'),
    equipment: byKind('equipment'),
    steps: byKind('step'),
    questions: byKind('question'),
    diagrams: state.diagrams.filter((d) => d.projectId === p.id).map(({ projectId: _p, ...rest }) => rest),
    totals: totalsOf(items),
    versions: p.versions,
  }
}

function itemValues(body: Record<string, unknown>) {
  const out: Partial<ProjectItem> = {}
  for (const field of ITEM_FIELDS) if (body?.[field] !== undefined) (out as Record<string, unknown>)[field] = body[field]
  return out
}

function handle(state: ProjectsState, req: DemoRequest) {
  const { method, parts, body } = req
  if (parts[0] !== 'households' || parts[2] !== 'projects') return NO_ROUTE
  const hid = Number(parts[1])
  const pid = parts[3] ? Number(parts[3]) : null
  const find = () => state.projects.find((p) => p.id === pid && p.householdId === hid) ?? notFound('Project')
  const touch = (p: ProjectRow) => (p.updatedAt = req.now())
  const route = `${method} ${parts.slice(2).map((s) => (/^\d+$/.test(s) ? ':id' : s)).join('/')}`

  switch (route) {
    case 'GET projects':
      return state.projects
        .filter((p) => p.householdId === hid)
        .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
        .map((p) => ({ ...header(state, p), totals: detail(state, p).totals }))
    case 'POST projects': {
      const title = typeof body?.title === 'string' ? body.title.trim() : ''
      if (!title) throw new ApiError(400, 'title is required')
      const newId = req.id()
      const stamp = req.now()
      state.projects.push({ id: newId, householdId: hid, title, summary: body.summary ?? null, status: 'planning', budget: null, targetDate: null, startDate: null, durationDays: null, dependsOn: [], notes: null, proposal: null, proposalAppliedAt: null, edited: [], version: 1, createdAt: stamp, updatedAt: stamp, versions: [{ version: 1, note: null, createdAt: stamp }] })
      return { id: newId, version: 1, created: true, kept: [], dropped: [], warnings: [] }
    }
    case 'GET projects/:id':
      return detail(state, find())
    case 'GET projects/:id/pdf':
      // The server makes the PDF, and the demo has no server.
      find()
      throw new ApiError(400, 'The demo can’t make a PDF. Connect Tuis to your server to export a project.')
    case 'PATCH projects/:id': {
      const p = find()
      if (body?.status !== undefined && !(PROJECT_STATUSES as readonly string[]).includes(body.status)) throw new ApiError(400, 'status is not valid')
      for (const id of (body?.dependsOn ?? []) as number[]) {
        const other = state.projects.find((x) => x.id === id && x.householdId === hid)
        if (!other) throw new ApiError(400, `dependsOn: project ${id} is not in the household`)
        if (id === p.id) throw new ApiError(400, 'dependsOn: a project cannot depend on itself')
        if (projectsBefore(id, state.projects).has(p.id)) throw new ApiError(400, `dependsOn: "${other.title}" already waits for "${p.title}"`)
      }
      for (const field of ['title', 'summary', 'status', 'budget', 'targetDate', 'startDate', 'durationDays', 'dependsOn', 'notes'] as const) {
        if (body?.[field] === undefined) continue
        ;(p as unknown as Record<string, unknown>)[field] = field === 'status' ? (body.status as ProjectStatus) : body[field]
        if (field !== 'notes' && !p.edited.includes(field)) p.edited.push(field)
      }
      touch(p)
      return detail(state, p)
    }
    case 'DELETE projects/:id': {
      const p = find()
      state.projects = state.projects.filter((x) => x !== p)
      for (const x of state.projects) x.dependsOn = x.dependsOn.filter((id) => id !== p.id)
      state.items = state.items.filter((i) => i.projectId !== p.id)
      state.diagrams = state.diagrams.filter((d) => d.projectId !== p.id)
      return { success: true }
    }
    case 'POST projects/:id/items': {
      const p = find()
      if (!KINDS.includes(body?.kind)) throw new ApiError(400, 'kind must be material, equipment, step or question')
      if (!body?.name) throw new ApiError(400, 'name is required')
      const sortOrder = Math.max(0, ...state.items.filter((i) => i.projectId === p.id).map((i) => i.sortOrder)) + 1
      const base = { id: req.id(), projectId: p.id, sortOrder, kind: body.kind as ItemKind, key: null, origin: 'user' as const, section: null, name: body.name, body: null, quantity: null, unit: null, unitPrice: null, supplier: null, url: null, priceDate: null, source: null, diagramKey: null, duration: null, vendorId: null, edited: [], done: false, doneAt: null, doneBy: null, dropped: false, removed: false, cost: null }
      state.items.push({ ...base, ...itemValues(body) })
      touch(p)
      return detail(state, p)
    }
    case 'PATCH projects/:id/items/:id': {
      const p = find()
      const item = state.items.find((i) => i.projectId === p.id && i.id === Number(parts[5])) ?? notFound('Item')
      const values = itemValues(body)
      Object.assign(item, values)
      if (item.origin === 'claude') for (const f of Object.keys(values)) if (!item.edited.includes(f)) item.edited.push(f)
      if (typeof body?.done === 'boolean') {
        item.done = body.done
        item.doneAt = body.done ? req.now() : null
        item.doneBy = body.done ? (body.userId ?? null) : null
      }
      if (body?.restore === true) {
        item.removed = false
        item.dropped = false
      }
      touch(p)
      return detail(state, p)
    }
    case 'DELETE projects/:id/items/:id': {
      const p = find()
      const item = state.items.find((i) => i.projectId === p.id && i.id === Number(parts[5])) ?? notFound('Item')
      if (item.origin === 'user') state.items = state.items.filter((i) => i !== item)
      else {
        item.removed = true
        item.dropped = true
      }
      touch(p)
      return detail(state, p)
    }
  }
  return NO_ROUTE
}

export const projects = defineArea<ProjectsState>({ key: 'projects', seed, handle })
