import { ApiError } from '@/api/http'
import type { CostInput, RecurringCost } from '@/api/recurring'
import { addDays, todayIso } from '@/lib/dates'
import { addPeriods, COST_KINDS, costFigures, dueAfter, dueOn, PERIOD_UNITS, sortPrices, type Outcome, type PriceEntry } from '@/lib/recurring'
import type { DemoRequest } from './areas'

// Sample data and routes for the recurring costs. The routes follow
// src/app/api/households/[householdId]/finance/recurring/** on the server.

export interface DemoCost extends CostInput {
  id: number
  householdId: number
  endedOn: string | null
  createdAt: string | null
  updatedAt: string | null
  prices: PriceEntry[]
}

export function seedRecurring(): DemoCost[] {
  const today = todayIso()
  let id = 0
  let priceId = 0
  type Price = [amount: number, provider?: string, outcome?: Outcome, notes?: string]
  /** The prices are oldest first, and the last one started the current period. */
  const cost = (name: string, kind: CostInput['kind'], dueIn: number, every: [number, CostInput['everyUnit']], prices: Price[], more: Partial<CostInput> = {}): DemoCost => {
    const period = { everyCount: every[0], everyUnit: every[1] }
    const nextDue = addDays(today, dueIn)
    const provider = more.provider ?? null
    return {
      id: ++id,
      householdId: 1,
      name,
      kind,
      provider,
      ...period,
      nextDue,
      autoRenews: true,
      isEstimate: false,
      remindDays: null,
      userId: null,
      vehicleId: null,
      propertyId: null,
      isRego: false,
      url: null,
      notes: null,
      endedOn: null,
      createdAt: null,
      updatedAt: null,
      ...more,
      prices: prices.map(([amount, p, outcome, notes], i) => ({ id: ++priceId, date: addPeriods(nextDue, period, i - prices.length), amount, provider: p ?? provider, outcome: outcome ?? null, notes: notes ?? null })),
    }
  }
  return [
    cost('Home insurance', 'insurance', 24, [1, 'year'], [[1640], [1735, undefined, 'stayed'], [1840, undefined, 'stayed'], [2210, undefined, 'stayed']], { provider: 'Wattle Mutual', remindDays: 30, propertyId: 1, notes: 'Excess $750. Building and contents.' }),
    cost('Family car insurance', 'insurance', 160, [1, 'year'], [[1290, 'Coastline'], [1385, 'Coastline', 'stayed'], [1120, 'Banksia Cover', 'switched', 'Coastline wanted $1,460.']], { provider: 'Banksia Cover', remindDays: 30, vehicleId: 1 }),
    cost('Family car rego', 'bill', 132, [1, 'year'], [[876], [903]], { vehicleId: 1, isRego: true, autoRenews: false, remindDays: 7 }),
    cost('Council rates', 'bill', 41, [3, 'month'], [[598.9], [598.9], [612.4], [612.4]], { propertyId: 1, autoRenews: false, remindDays: 7 }),
    cost('Electricity', 'bill', 58, [3, 'month'], [[455.1], [512.35], [431.8], [486.2]], { provider: 'Brightside Energy', isEstimate: true, remindDays: 7 }),
    cost('Internet', 'subscription', 12, [1, 'month'], [[79], [89]], { provider: 'Lorikeet Internet' }),
    cost('Music streaming', 'subscription', 6, [1, 'month'], [[20.99], [23.99]]),
    cost('Driver licence', 'membership', 900, [10, 'year'], [[299]], { userId: 1, autoRenews: false, remindDays: 30 }),
    cost('Nursing association', 'membership', 200, [1, 'year'], [[640], [655]], { userId: 2, remindDays: 14 }),
  ]
}

/** All the recurring costs of the demo. The finance area keeps them. */
export function demoCosts(core: { areas: Record<string, unknown> }): DemoCost[] {
  return (core.areas.finance as { recurring?: DemoCost[] } | undefined)?.recurring ?? []
}

/** The same as withCostDates() on the server: the cost holds the rego and insurance dates. */
export function withCostDates<T extends { id: number; regoExpiry: string | null; insuranceExpiry: string | null; insuranceProvider?: string | null }>(vehicles: T[], core: { areas: Record<string, unknown> }, today: string) {
  const costs = demoCosts(core).filter((c) => !c.endedOn)
  return vehicles.map((v) => {
    const rego = costs.find((c) => c.vehicleId === v.id && c.isRego)
    const insurance = costs.find((c) => c.vehicleId === v.id && !c.isRego && c.kind === 'insurance')
    return {
      ...v,
      regoCostId: rego?.id ?? null,
      insuranceCostId: insurance?.id ?? null,
      ...(rego && { regoExpiry: dueOn(rego, today) }),
      ...(insurance && { insuranceExpiry: dueOn(insurance, today), insuranceProvider: insurance.provider ?? v.insuranceProvider }),
    }
  })
}

const show = (c: DemoCost, today: string): RecurringCost => ({ ...c, ...costFigures(c, today), prices: sortPrices(c.prices).reverse() })

const isDate = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)

function check(body: any, isNew: boolean) {
  const bad = (key: string, ok: boolean, message: string) => {
    if ((isNew || body[key] !== undefined) && !ok) throw new ApiError(400, message)
  }
  bad('name', !!body.name?.trim(), 'name is required')
  bad('kind', COST_KINDS.includes(body.kind), `kind must be one of ${COST_KINDS.join(', ')}`)
  bad('everyUnit', PERIOD_UNITS.includes(body.everyUnit), `everyUnit must be one of ${PERIOD_UNITS.join(', ')}`)
  bad('nextDue', isDate(body.nextDue), 'nextDue must be a date (YYYY-MM-DD)')
}

function checkAmount(amount: unknown) {
  if (typeof amount !== 'number' || amount < 0) throw new ApiError(400, 'amount must be a number, 0 or more')
}

export function handleRecurring(state: { recurring: DemoCost[] }, route: string, req: DemoRequest, hid: number): unknown {
  const { method, parts, today } = req
  const body = req.body ?? {}
  const ok = { success: true as const }
  const find = () => {
    const cost = state.recurring.find((c) => c.id === Number(parts[4]) && c.householdId === hid)
    if (!cost) throw new ApiError(404, 'Recurring cost not found')
    return cost
  }
  switch (route) {
    case 'GET /recurring':
      return state.recurring
        .filter((c) => c.householdId === hid)
        .map((c) => show(c, today))
        .sort((a, b) => a.dueOn.localeCompare(b.dueOn) || a.id - b.id)
    case 'POST /recurring': {
      check(body, true)
      checkAmount(body.amount)
      const { amount, since, ...fields } = body
      const id = req.id()
      const cost: DemoCost = { provider: null, everyCount: 1, autoRenews: true, isEstimate: false, remindDays: null, userId: null, vehicleId: null, propertyId: null, isRego: false, url: null, notes: null, endedOn: null, ...fields, id, householdId: hid, createdAt: req.now(), updatedAt: req.now(), prices: [] }
      const start = addPeriods(cost.nextDue, cost, -1)
      cost.prices.push({ id: req.id(), date: since ?? (start < today ? start : today), amount, provider: cost.provider, outcome: null, notes: null })
      state.recurring.push(cost)
      return { ...ok, id }
    }
    case 'GET /recurring/:id':
      return show(find(), today)
    case 'PUT /recurring/:id': {
      const cost = find()
      check(body, false)
      const { id: _id, householdId: _hid, prices: _prices, ...fields } = body
      Object.assign(cost, fields, { updatedAt: req.now() })
      return ok
    }
    case 'DELETE /recurring/:id': {
      const cost = find()
      state.recurring = state.recurring.filter((c) => c !== cost)
      return ok
    }
    case 'POST /recurring/:id/prices': {
      const cost = find()
      checkAmount(body.amount)
      if (!isDate(body.date)) throw new ApiError(400, 'date must be a date (YYYY-MM-DD)')
      const price: PriceEntry = { id: req.id(), date: body.date, amount: body.amount, provider: body.provider ?? cost.provider, outcome: body.outcome ?? null, notes: body.notes ?? null }
      cost.prices.push(price)
      if (body.renew) Object.assign(cost, { nextDue: dueAfter(cost.nextDue, cost, price.date), provider: price.provider })
      return { ...ok, id: price.id, nextDue: cost.nextDue }
    }
    case 'PUT /recurring/:id/prices/:id':
    case 'DELETE /recurring/:id/prices/:id': {
      const cost = find()
      const price = cost.prices.find((p) => p.id === Number(parts[6]))
      if (!price) throw new ApiError(404, 'Price not found')
      if (method === 'PUT') Object.assign(price, body, { id: price.id })
      else cost.prices = cost.prices.filter((p) => p !== price)
      return ok
    }
  }
  throw new ApiError(404, 'Not found')
}
