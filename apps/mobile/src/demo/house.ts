// Sample data and routes for appliances, vendors and quotes. See src/demo/areas.ts.
// The routes follow the handlers in src/app/api/households/[householdId]/{appliances,vendors,quotes}
// and src/app/api/quotes/budget of the Tuis server.
import { ApiError } from '@/api/http'
import type { FileInfo } from '@/api/files'
import type { Appliance, Quote, QuoteBudget, ServiceHistoryItem, Vendor } from '@/api/house'
import { addDays, todayIso } from '@/lib/dates'
import { demoPlace } from './place'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'
import type { DemoDb } from './server'

type QuoteRow = Omit<Quote, 'vendorName' | 'vendorCategory'> & { householdId: number | null }

/** A chore completion with a vendor and a cost. The core demo completions have neither. */
interface Job {
  id: number
  taskId: number
  completedAt: string
  vendorId: number | null
  cost: string | null
}

/** A document of an appliance. `url` is the file on this device. The sample documents have none. */
type DemoFile = FileInfo & { applianceId: number; url: string | null }

export interface HouseState {
  files: DemoFile[]
  appliances: Appliance[]
  vendors: Vendor[]
  quotes: QuoteRow[]
  jobs: Job[]
  budget: QuoteBudget
}

const ok = { success: true as const }

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

/** The order of "ORDER BY updated_at DESC" in SQLite: a null date comes last. */
function byUpdatedDesc<T extends { updatedAt: string | null }>(rows: T[]): T[] {
  return [...rows].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
}

const like = (value: string | null, text: string) => !!value && value.toLowerCase().includes(text.toLowerCase())

function seed(core: DemoDb): HouseState {
  const today = todayIso()
  const d = (n: number) => addDays(today, n)
  const stamp = `${d(-30)}T09:00:00.000Z`
  const at = (n: number) => `${d(n)}T09:00:00.000Z`

  const vendor = (id: number, name: string, category: string | null, phone: string | null, email: string | null, website: string | null, rating: number | null, notes: string | null, updated: number): Vendor => ({
    id,
    name,
    category,
    phone,
    email,
    website,
    notes,
    rating,
    householdId: 1,
    createdAt: stamp,
    updatedAt: at(updated),
  })
  const vendors = [
    vendor(901, 'Harbour Plumbing', 'Plumber', '0412 345 678', 'jobs@harbourplumbing.com.au', 'https://harbourplumbing.com.au', 5, 'Fixed the leak under the laundry tub. Give them 24 hours notice.', -2),
    vendor(902, 'Bright Spark Electrical', 'Electrician', '(02) 9555 0142', 'office@brightspark.com.au', null, 4, null, -3),
    vendor(903, 'CoolBreeze Air', 'HVAC', '1300 555 019', null, 'https://coolbreezeair.com.au', 4, 'Services the Daikin every autumn.', -30),
    vendor(904, 'Green Thumb Gardens', 'Landscaping', '0400 111 222', null, null, 3, 'Mows when we are away. Cash or bank transfer.', -24),
    vendor(905, 'Sparkle Clean Co', 'Cleaning', null, 'hello@sparkleclean.com.au', null, null, null, -21),
  ]

  const appliance = (id: number, name: string, location: string | null, brand: string | null, model: string | null, purchase: number | null, warranty: number | null, manualUrl: string | null, warrantyDocUrl: string | null, notes: string | null, updated: number): Appliance => ({
    id,
    name,
    location,
    brand,
    model,
    purchaseDate: purchase === null ? null : d(purchase),
    warrantyExpiry: warranty === null ? null : d(warranty),
    manualUrl,
    warrantyDocUrl,
    householdId: 1,
    notes,
    siteId: name === 'Dishwasher' ? 1 : null,
    featureKey: name === 'Dishwasher' ? 'kitchen' : null,
    createdAt: stamp,
    updatedAt: at(updated),
  })
  const appliances = [
    appliance(801, 'Dishwasher', 'Kitchen', 'Bosch', 'SMS6ZCI42A', -700, 30, null, null, 'Clean the filter each month.', -1),
    appliance(802, 'Fridge', 'Kitchen', 'Fisher & Paykel', 'RF610ADX5', -1500, -400, null, null, null, -5),
    appliance(803, 'Washing machine', 'Laundry', 'LG', 'WV9-1410W', -200, 1625, null, null, 'Five year parts and labour warranty.', -8),
    appliance(804, 'Split system air conditioner', 'Living Room', 'Daikin', 'FTXM50', -900, 900, 'https://www.daikin.com.au/support', null, 'Service each autumn.', -30),
    appliance(805, 'Lawn mower', 'Garage', 'Victa', 'Corvette 200', -1200, null, null, null, 'Use unleaded fuel.', -24),
    appliance(806, 'Oven', 'Kitchen', 'Westinghouse', 'WVE665S', -2000, -900, null, null, null, -60),
  ]

  const file = (id: number, applianceId: number, kind: string, name: string, size: number): DemoFile => ({ id, applianceId, kind, name, contentType: 'application/pdf', size, createdAt: stamp, url: null })
  const files = [
    file(8101, 801, 'manual', 'Bosch dishwasher manual.pdf', 4_821_000),
    file(8102, 801, 'receipt', 'Receipt.pdf', 184_000),
    file(8103, 802, 'manual', 'Fridge user guide.pdf', 7_340_000),
    file(8104, 803, 'warranty', 'LG five year warranty.pdf', 512_000),
  ]

  // Link some of the core chores to the appliances, as the server does with tasks.appliance_id.
  const link = (taskName: string, applianceId: number) => {
    const task = core.tasks.find((t) => t.name === taskName)
    if (task) task.applianceId = applianceId
    return task?.id
  }
  link('Unload dishwasher', 801)
  const oven = link('Clean the oven', 806)
  const mow = link('Mow the lawn', 805)
  const gutters = core.tasks.find((t) => t.name === 'Clean the gutters')?.id

  const jobs: Job[] = []
  const job = (taskId: number | undefined, days: number, vendorId: number, cost: string | null) => {
    if (taskId) jobs.push({ id: 9001 + jobs.length, taskId, completedAt: d(days), vendorId, cost })
  }
  job(gutters, -50, 904, '$220')
  job(mow, -24, 904, '$60')
  job(mow, -52, 904, '$60')
  job(oven, -21, 905, '$145.50')

  const quote = (id: number, description: string, vendorId: number | null, total: number, labour: number | null, materials: number | null, other: number | null, status: string, received: number | null, notes: string | null, updated: number): QuoteRow => ({
    id,
    vendorId,
    description,
    total,
    labour,
    materials,
    other,
    status,
    receivedDate: received === null ? null : d(received),
    householdId: 1,
    notes,
    createdAt: stamp,
    updatedAt: at(updated),
  })
  const quotes = [
    quote(701, 'Replace the hot water system', 901, 3850, 1200, 2450, 200, 'pending', -5, 'Gas storage unit, 170 L. Includes removal of the old unit.', -5),
    quote(702, 'Two power points in the garage', 902, 640, 480, 160, null, 'pending', -3, null, -3),
    quote(703, 'Heat pump hot water system', null, 5200, null, null, null, 'rejected', -10, 'The price does not include the state rebate.', -9),
    quote(704, 'Service the split system', 903, 189, 189, null, null, 'accepted', -40, null, -30),
    quote(705, 'Garden clean-up after winter', 904, 450, 450, null, null, 'archived', -120, null, -100),
  ]

  return {
    files,
    appliances,
    vendors,
    quotes,
    jobs,
    budget: { found: true, budgeted: 6000, spent: 1580, remaining: 4420, categoryName: 'Home Maintenance' },
  }
}

function withVendor(state: HouseState, q: QuoteRow): Quote {
  const v = q.vendorId ? state.vendors.find((x) => x.id === q.vendorId) : undefined
  const { householdId: _householdId, ...rest } = q
  return { ...rest, vendorName: v?.name ?? null, vendorCategory: v?.category ?? null }
}

function serviceHistory(state: HouseState, core: DemoDb, taskIds: Set<number>): ServiceHistoryItem[] {
  const name = (taskId: number) => core.tasks.find((t) => t.id === taskId)?.name ?? ''
  const fromCore = core.completions
    .filter((c) => taskIds.has(c.taskId))
    .map((c) => ({ id: c.id, taskId: c.taskId, taskName: name(c.taskId), completedAt: c.completedAt, vendorId: c.vendorId ?? null, cost: c.cost ?? null }))
  const fromJobs = state.jobs.filter((j) => taskIds.has(j.taskId)).map((j) => ({ ...j, taskName: name(j.taskId) }))
  return [...fromCore, ...fromJobs].sort((a, b) => b.completedAt.localeCompare(a.completedAt))
}

const fileInfo = ({ id, kind, name, contentType, size, createdAt }: DemoFile): FileInfo => ({ id, kind, name, contentType, size, createdAt })
const filesOf = (state: HouseState, applianceId: number) => state.files.filter((f) => f.applianceId === applianceId).map(fileInfo)

function handle(state: HouseState, req: DemoRequest, core: DemoDb): unknown {
  const { parts, params, body } = req
  const hid = Number(parts[1])
  const id = Number(parts[3])

  switch (req.route) {
    // ------------------------------------------------------------ Appliances
    case 'GET households/:id/appliances': {
      const search = params.get('search')
      const location = params.get('location')
      return byUpdatedDesc(
        state.appliances.filter(
          (a) => a.householdId === hid && (!search || like(a.name, search) || like(a.brand, search) || like(a.model, search)) && (!location || a.location === location),
        ),
      )
    }
    case 'POST households/:id/appliances': {
      if (!body?.name) throw new ApiError(400, 'Name is required')
      const newId = req.id()
      state.appliances.push({
        id: newId,
        name: body.name,
        location: body.location || null,
        brand: body.brand || null,
        model: body.model || null,
        purchaseDate: body.purchaseDate || null,
        warrantyExpiry: body.warrantyExpiry || null,
        manualUrl: body.manualUrl || null,
        warrantyDocUrl: body.warrantyDocUrl || null,
        householdId: hid,
        notes: body.notes || null,
        siteId: null,
        featureKey: null,
        ...demoPlace(core, body, hid),
        // The server writes null here, so a new appliance comes last in the list.
        createdAt: null,
        updatedAt: null,
      })
      return { success: true, id: newId }
    }
    case 'GET households/:id/appliances/:id': {
      const appliance = state.appliances.find((a) => a.id === id && a.householdId === hid) ?? notFound('Appliance')
      const tasks = core.tasks.filter((t) => t.applianceId === id)
      return { ...appliance, tasks, serviceHistory: serviceHistory(state, core, new Set(tasks.map((t) => t.id))), files: filesOf(state, id) }
    }
    case 'PUT households/:id/appliances/:id': {
      const appliance = state.appliances.find((a) => a.id === id && a.householdId === hid) ?? notFound('Appliance')
      Object.assign(appliance, {
        name: body?.name || appliance.name,
        location: body?.location || null,
        brand: body?.brand || null,
        model: body?.model || null,
        purchaseDate: body?.purchaseDate || null,
        warrantyExpiry: body?.warrantyExpiry || null,
        manualUrl: body?.manualUrl || null,
        warrantyDocUrl: body?.warrantyDocUrl || null,
        notes: body?.notes || null,
        ...demoPlace(core, body, hid),
        updatedAt: req.now(),
      })
      return ok
    }
    case 'DELETE households/:id/appliances/:id': {
      if (!state.appliances.some((a) => a.id === id && a.householdId === hid)) notFound('Appliance')
      for (const t of core.tasks) if (t.applianceId === id) t.applianceId = null
      state.appliances = state.appliances.filter((a) => a.id !== id)
      state.files = state.files.filter((f) => f.applianceId !== id)
      return ok
    }

    // The server gets form data here. The demo gets the facts of the file. See postFile in src/api/uploads.ts.
    case 'POST households/:id/appliances/:id/files': {
      if (!state.appliances.some((a) => a.id === id && a.householdId === hid)) notFound('Appliance')
      const added: DemoFile = { id: req.id(), applianceId: id, kind: body.kind, name: body.name, contentType: body.contentType, size: body.size, createdAt: req.now(), url: body.url ?? null }
      state.files.push(added)
      return fileInfo(added)
    }
    case 'GET households/:id/appliances/:id/files':
      return filesOf(state, id)
    case 'GET households/:id/appliances/:id/files/:id/link': {
      const found = state.files.find((f) => f.id === Number(parts[5]) && f.applianceId === id) ?? notFound('File')
      if (!found.url) throw new ApiError(404, 'The sample documents have no file. Add your own to try it.')
      return { url: found.url }
    }
    case 'DELETE households/:id/appliances/:id/files/:id': {
      const fileId = Number(parts[5])
      if (!state.files.some((f) => f.id === fileId && f.applianceId === id)) notFound('File')
      state.files = state.files.filter((f) => f.id !== fileId)
      return ok
    }

    // ------------------------------------------------------------ Vendors
    case 'GET households/:id/vendors': {
      const search = params.get('search')
      const category = params.get('category')
      return byUpdatedDesc(state.vendors.filter((v) => v.householdId === hid && (!search || like(v.name, search) || like(v.notes, search)) && (!category || v.category === category)))
    }
    case 'POST households/:id/vendors': {
      if (!body?.name) throw new ApiError(400, 'Name is required')
      const newId = req.id()
      state.vendors.push({
        id: newId,
        name: body.name,
        category: body.category || null,
        phone: body.phone || null,
        email: body.email || null,
        website: body.website || null,
        notes: body.notes || null,
        rating: body.rating || null,
        householdId: hid,
        createdAt: null,
        updatedAt: null,
      })
      return { success: true, id: newId }
    }
    case 'GET households/:id/vendors/:id': {
      const vendor = state.vendors.find((v) => v.id === id && v.householdId === hid) ?? notFound('Vendor')
      const jobHistory = state.jobs
        .filter((j) => j.vendorId === id)
        .sort((a, b) => b.completedAt.localeCompare(a.completedAt))
        .map((j) => ({ id: j.id, taskId: j.taskId, taskName: core.tasks.find((t) => t.id === j.taskId)?.name ?? '', completedAt: j.completedAt, cost: j.cost }))
      return { ...vendor, jobHistory }
    }
    case 'PUT households/:id/vendors/:id': {
      const vendor = state.vendors.find((v) => v.id === id && v.householdId === hid) ?? notFound('Vendor')
      Object.assign(vendor, {
        name: body?.name || vendor.name,
        category: body?.category || null,
        phone: body?.phone || null,
        email: body?.email || null,
        website: body?.website || null,
        notes: body?.notes || null,
        rating: body?.rating || null,
        updatedAt: req.now(),
      })
      return ok
    }
    case 'DELETE households/:id/vendors/:id': {
      if (!state.vendors.some((v) => v.id === id && v.householdId === hid)) notFound('Vendor')
      // The server unlinks completions and vehicle services. Quotes keep the ID and lose the name.
      for (const j of state.jobs) if (j.vendorId === id) j.vendorId = null
      state.vendors = state.vendors.filter((v) => v.id !== id)
      return ok
    }

    // ------------------------------------------------------------ Quotes
    case 'GET households/:id/quotes': {
      const status = params.get('status')
      return byUpdatedDesc(state.quotes.filter((q) => q.householdId === hid && (!status || q.status === status))).map((q) => withVendor(state, q))
    }
    case 'POST households/:id/quotes': {
      if (!body?.description || body.total === undefined) throw new ApiError(400, 'Description and total are required')
      const newId = req.id()
      const stamp = req.now()
      state.quotes.push({
        id: newId,
        vendorId: body.vendorId || null,
        description: body.description,
        total: body.total,
        labour: body.labour || null,
        materials: body.materials || null,
        other: body.other || null,
        status: body.status || 'pending',
        receivedDate: body.receivedDate || null,
        householdId: hid,
        notes: body.notes || null,
        // The database fills in CURRENT_TIMESTAMP.
        createdAt: stamp,
        updatedAt: stamp,
      })
      return { success: true, id: newId }
    }
    case 'GET households/:id/quotes/:id': {
      const quote = state.quotes.find((q) => q.id === id && q.householdId === hid) ?? notFound('Quote')
      return withVendor(state, quote)
    }
    case 'PUT households/:id/quotes/:id': {
      const quote = state.quotes.find((q) => q.id === id && q.householdId === hid) ?? notFound('Quote')
      for (const key of ['description', 'vendorId', 'total', 'labour', 'materials', 'other', 'status', 'receivedDate', 'notes'] as const) {
        if (body?.[key] !== undefined) (quote as Record<string, unknown>)[key] = body[key]
      }
      quote.updatedAt = req.now()
      return ok
    }
    case 'DELETE households/:id/quotes/:id': {
      if (!state.quotes.some((q) => q.id === id && q.householdId === hid)) notFound('Quote')
      state.quotes = state.quotes.filter((q) => q.id !== id)
      return ok
    }
    case 'GET quotes/budget':
      return state.budget
  }
  return NO_ROUTE
}

export const house = defineArea<HouseState>({ key: 'house', seed, handle })
