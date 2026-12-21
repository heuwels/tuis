// Sample data and routes for the demo. See src/demo/areas.ts.
// The routes copy the handlers in src/app/api/vehicles/** on the server.
import { ApiError } from '@/api/http'
import type { FuelAnalytics, FuelLog, FuelMonth, Vehicle, VehicleCostSummary, VehicleService } from '@/api/vehicles'
import { addDays, todayIso } from '@/lib/dates'
import { demoPlace } from './place'
import { defineArea, NO_ROUTE } from './areas'

type ServiceRow = Omit<VehicleService, 'vendorName'>

export interface VehiclesState {
  vehicles: Vehicle[]
  services: ServiceRow[]
  fuel: FuelLog[]
}

// ---------------------------------------------------------------- Calculations

/** The same sums as GET /api/vehicles/:id/costs. */
export function costSummary(logs: FuelLog[], services: { cost: number | null }[]): VehicleCostSummary {
  const totalFuelCost = logs.reduce((s, l) => s + l.costTotal, 0)
  const totalFuelLitres = logs.reduce((s, l) => s + l.litres, 0)
  const totalServiceCost = services.reduce((s, x) => s + (x.cost ?? 0), 0)
  const odos = logs.map((l) => l.odometer)
  const minOdo = odos.length ? Math.min(...odos) : null
  const maxOdo = odos.length ? Math.max(...odos) : null
  const totalKmTracked = minOdo && maxOdo ? maxOdo - minOdo : 0

  let economyLitres = 0
  let economyKm = 0
  let lastFullOdo: number | null = null
  for (const log of [...logs].sort((a, b) => a.odometer - b.odometer)) {
    const full = log.isFullTank === 1
    if (lastFullOdo === null) {
      if (full) lastFullOdo = log.odometer
      continue
    }
    if (full) {
      const distance = log.odometer - lastFullOdo
      if (distance > 0) {
        economyLitres += log.litres
        economyKm += distance
      }
      lastFullOdo = log.odometer
    }
  }

  const totalCost = totalFuelCost + totalServiceCost
  return {
    totalFuelCost,
    totalServiceCost,
    totalCost,
    totalFuelLitres,
    totalKmTracked,
    costPerKm: totalKmTracked > 0 ? totalCost / totalKmTracked : null,
    avgFuelConsumption: economyKm > 0 ? (economyLitres / economyKm) * 100 : null,
  }
}

/** "2026-03" minus n months. */
function monthsBefore(today: string, n: number): string {
  const [y, m] = today.split('-').map(Number)
  const total = y * 12 + (m - 1) - n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

function costPerKm(months: { totalSpend: number; distanceKm: number | null }[]): number | null {
  const spend = months.reduce((s, m) => s + m.totalSpend, 0)
  const distance = months.reduce((s, m) => s + (m.distanceKm ?? 0), 0)
  return distance > 0 ? spend / distance : null
}

/** The same figures as GET /api/vehicles/:id/fuel-analytics. */
export function fuelAnalytics(input: FuelLog[], today: string = todayIso()): FuelAnalytics {
  const logs = [...input].sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
  if (logs.length < 2) return { monthlyData: [], keyMetrics: null, spendBreakdown: null }

  type Bucket = { month: string; spend: number; litres: number; priceSum: number; priceCount: number; minOdo: number; maxOdo: number; ecoLitres: number; ecoKm: number }
  const buckets = new Map<string, Bucket>()
  for (const log of logs) {
    const month = log.date.slice(0, 7)
    const b = buckets.get(month) ?? { month, spend: 0, litres: 0, priceSum: 0, priceCount: 0, minOdo: Infinity, maxOdo: -Infinity, ecoLitres: 0, ecoKm: 0 }
    buckets.set(month, b)
    b.spend += log.costTotal
    b.litres += log.litres
    if (log.costPerLitre) {
      b.priceSum += log.costPerLitre
      b.priceCount += 1
    }
    b.minOdo = Math.min(b.minOdo, log.odometer)
    b.maxOdo = Math.max(b.maxOdo, log.odometer)
  }

  let lastFullOdo: number | null = null
  for (const log of logs) {
    const full = log.isFullTank === 1
    if (lastFullOdo === null) {
      if (full) lastFullOdo = log.odometer
      continue
    }
    if (full) {
      const distance = log.odometer - lastFullOdo
      if (distance > 0) {
        const b = buckets.get(log.date.slice(0, 7))!
        b.ecoLitres += log.litres
        b.ecoKm += distance
      }
      lastFullOdo = log.odometer
    }
  }

  const monthlyData: FuelMonth[] = [...buckets.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((b) => ({
      month: b.month,
      avgPricePerLitre: b.priceCount > 0 ? b.priceSum / b.priceCount : null,
      distanceKm: b.maxOdo > b.minOdo ? b.maxOdo - b.minOdo : null,
      fuelEconomy: b.ecoKm > 0 ? (b.ecoLitres / b.ecoKm) * 100 : null,
      totalSpend: b.spend,
      litres: b.litres,
    }))

  const threeMonthsAgo = monthsBefore(today, 3)
  const sixMonthsAgo = monthsBefore(today, 6)
  const priced = (list: FuelLog[]) => list.filter((l) => l.costPerLitre).length
  const priceSum = (list: FuelLog[]) => list.reduce((s, l) => s + (l.costPerLitre ?? 0), 0)
  const recentLogs = logs.filter((l) => l.date.slice(0, 7) >= threeMonthsAgo)
  const withDistance = monthlyData.filter((m) => m.distanceKm)

  const currentMonth = today.slice(0, 7)
  const previousMonth = monthsBefore(today, 1)
  const cur = monthlyData.find((m) => m.month === currentMonth)
  const prev = monthlyData.find((m) => m.month === previousMonth)
  let spendBreakdown: FuelAnalytics['spendBreakdown'] = null
  if (cur && prev && prev.totalSpend > 0) {
    const curPrice = cur.avgPricePerLitre ?? 0
    const prevPrice = prev.avgPricePerLitre ?? 0
    spendBreakdown = {
      currentMonth,
      previousMonth,
      currentSpend: cur.totalSpend,
      previousSpend: prev.totalSpend,
      spendDelta: cur.totalSpend - prev.totalSpend,
      priceEffect: (curPrice - prevPrice) * prev.litres,
      volumeEffect: (cur.litres - prev.litres) * prevPrice,
    }
  }

  return {
    monthlyData,
    keyMetrics: {
      rolling3MonthPrice: priced(recentLogs) > 0 ? priceSum(recentLogs) / priced(recentLogs) : null,
      allTimePrice: priced(logs) > 0 ? priceSum(logs) / priced(logs) : null,
      avgMonthlyDistance: withDistance.length > 0 ? withDistance.reduce((s, m) => s + (m.distanceKm ?? 0), 0) / withDistance.length : null,
      recentCostPerKm: costPerKm(monthlyData.filter((m) => m.month >= threeMonthsAgo)),
      priorCostPerKm: costPerKm(monthlyData.filter((m) => m.month >= sixMonthsAgo && m.month < threeMonthsAgo)),
    },
    spendBreakdown,
  }
}

// ---------------------------------------------------------------- Seed

function seedState(): VehiclesState {
  const today = todayIso()
  const d = (days: number) => addDays(today, days)
  const stamp = new Date().toISOString()
  const old = `${d(-30)}T09:00:00.000Z`
  const base = { vin: null, imageUrl: null, siteId: 1 as number | null, featureKey: 'driveway' as string | null, createdAt: old, updatedAt: old }
  const vehicles: Vehicle[] = [
    {
      ...base,
      id: 1,
      name: 'Family car',
      make: 'Toyota',
      model: 'RAV4 Hybrid',
      year: 2021,
      colour: 'Silver',
      regoNumber: '1AB2CD',
      regoState: 'VIC',
      vin: 'JTMRWRFV10D123456',
      purchaseDate: '2021-06-14',
      purchasePrice: 42990,
      currentOdometer: 0,
      regoExpiry: d(18),
      insuranceProvider: 'RACV',
      insuranceExpiry: d(142),
      warrantyExpiryDate: d(560),
      warrantyExpiryKm: 150000,
      notes: 'Tyre pressure 36 psi front and back.',
    },
    {
      ...base,
      id: 2,
      name: 'Ute',
      make: 'Ford',
      model: 'Ranger XLT',
      year: 2017,
      colour: 'White',
      regoNumber: 'XYZ789',
      regoState: 'VIC',
      purchaseDate: '2019-02-02',
      purchasePrice: 31500,
      currentOdometer: 0,
      regoExpiry: d(205),
      insuranceProvider: 'Budget Direct',
      insuranceExpiry: d(-4),
      warrantyExpiryDate: null,
      warrantyExpiryKm: null,
      notes: null,
    },
  ]

  // A fixed sequence, so the demo looks the same each time.
  let n = 7
  const rand = () => {
    n = (n * 9301 + 49297) % 233280
    return n / 233280
  }
  const fuel: FuelLog[] = []
  let fuelId = 0
  const fills = (vehicleId: number, startOdo: number, every: number, count: number, tank: number, kmPer: number, stations: string[]) => {
    let odo = startOdo
    for (let i = count; i >= 0; i--) {
      const date = d(-i * every - Math.floor(rand() * 3))
      const partial = i === 6
      odo += Math.round(kmPer * (0.85 + rand() * 0.3))
      const litres = Math.round((partial ? tank * 0.45 : tank * (0.72 + rand() * 0.2)) * 100) / 100
      const price = Math.round((1.82 + rand() * 0.32 + (i % 5 === 0 ? 0.08 : 0)) * 1000) / 1000
      const costTotal = Math.round(litres * price * 100) / 100
      fuel.push({ id: ++fuelId, vehicleId, date, odometer: odo, litres, costTotal, costPerLitre: costTotal / litres, station: stations[i % stations.length], isFullTank: partial ? 0 : 1, notes: null, createdAt: stamp })
    }
    vehicles.find((v) => v.id === vehicleId)!.currentOdometer = odo
  }
  fills(1, 46120, 11, 22, 55, 540, ['Shell Heidelberg', 'BP Ivanhoe', 'Ampol Bundoora'])
  fills(2, 128400, 16, 14, 80, 610, ['Costco Epping', 'United Thomastown'])

  const odoOf = (vehicleId: number, back: number) => vehicles.find((v) => v.id === vehicleId)!.currentOdometer! - back
  const service = (id: number, vehicleId: number, date: string, description: string, serviceType: string, cost: number | null, back: number, isDiy = 0, notes: string | null = null): ServiceRow => ({
    id,
    vehicleId,
    date,
    odometer: odoOf(vehicleId, back),
    vendorId: null,
    cost,
    description,
    serviceType,
    receiptUrl: null,
    isDiy,
    notes,
    createdAt: stamp,
  })
  const services: ServiceRow[] = [
    service(1, 1, d(-48), '50,000 km service', 'Scheduled Service', 389, 2600, 0, 'Next service at 65,000 km.'),
    service(2, 1, d(-190), 'Four new tyres', 'Tyres', 1120, 10200),
    service(3, 1, d(-230), 'Wiper blades', 'Other', 42, 12400, 1),
    service(4, 2, d(-75), 'Front brake pads and rotors', 'Brakes', 640, 2700),
    service(5, 2, d(-160), 'Roadworthy inspection', 'Inspection', 180, 6100),
  ]
  return { vehicles, services, fuel }
}

// ---------------------------------------------------------------- Routes

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

/** The vendor name, if the demo has a vendors list in another area module. */
function vendorName(core: { areas: Record<string, unknown> }, vendorId: number | null): string | null {
  if (!vendorId) return null
  for (const area of Object.values(core.areas)) {
    const list = (area as { vendors?: unknown } | null)?.vendors
    if (Array.isArray(list)) {
      const v = list.find((x: { id?: number }) => x?.id === vendorId) as { name?: string } | undefined
      if (v?.name) return v.name
    }
  }
  return null
}

const byDateDesc = <T extends { date: string; id: number }>(a: T, b: T) => b.date.localeCompare(a.date) || b.id - a.id

function bumpOdometer(v: Vehicle | undefined, odometer: number, now: string) {
  if (v && (!v.currentOdometer || odometer > v.currentOdometer)) {
    v.currentOdometer = odometer
    v.updatedAt = now
  }
}

export const vehicles = defineArea<VehiclesState>({
  key: 'vehicles',
  seed: () => seedState(),
  handle: (state, req, core) => {
    const { parts, body } = req
    const vid = Number(parts[1])
    const find = () => state.vehicles.find((v) => v.id === vid)
    const servicesOf = () =>
      state.services
        .filter((s) => s.vehicleId === vid)
        .sort(byDateDesc)
        .map((s) => ({ ...s, vendorName: vendorName(core, s.vendorId) }))
    const fuelOf = () => state.fuel.filter((l) => l.vehicleId === vid).sort((a, b) => b.date.localeCompare(a.date) || b.odometer - a.odometer)

    switch (req.route) {
      case 'GET vehicles': {
        const search = req.params.get('search')?.toLowerCase()
        const list = search ? state.vehicles.filter((v) => [v.name, v.make, v.model, v.regoNumber].some((f) => f?.toLowerCase().includes(search))) : state.vehicles
        return [...list].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '') || b.id - a.id)
      }
      case 'POST vehicles': {
        if (!body?.name) throw new ApiError(400, 'Name is required')
        const id = req.id()
        const f = (k: keyof Vehicle) => body[k] || null
        state.vehicles.push({
          id,
          name: body.name,
          make: f('make'),
          model: f('model'),
          year: f('year'),
          colour: f('colour'),
          regoNumber: f('regoNumber'),
          regoState: f('regoState'),
          vin: f('vin'),
          purchaseDate: f('purchaseDate'),
          purchasePrice: f('purchasePrice'),
          currentOdometer: f('currentOdometer'),
          imageUrl: f('imageUrl'),
          regoExpiry: f('regoExpiry'),
          insuranceProvider: f('insuranceProvider'),
          insuranceExpiry: f('insuranceExpiry'),
          warrantyExpiryDate: f('warrantyExpiryDate'),
          warrantyExpiryKm: f('warrantyExpiryKm'),
          notes: f('notes'),
          siteId: null,
          featureKey: null,
          ...demoPlace(core, body, null),
          createdAt: req.now(),
          updatedAt: req.now(),
        })
        return { success: true, id }
      }
      case 'GET vehicles/:id': {
        const v = find() ?? notFound('Vehicle')
        return { ...v, services: servicesOf(), fuelLogs: fuelOf() }
      }
      case 'PUT vehicles/:id': {
        const v = find() ?? notFound('Vehicle')
        const f = (k: keyof Vehicle) => body?.[k] ?? null
        Object.assign(v, {
          name: body?.name || v.name,
          make: f('make'),
          model: f('model'),
          year: f('year'),
          colour: f('colour'),
          regoNumber: f('regoNumber'),
          regoState: f('regoState'),
          vin: f('vin'),
          purchaseDate: f('purchaseDate'),
          purchasePrice: f('purchasePrice'),
          currentOdometer: f('currentOdometer'),
          imageUrl: f('imageUrl'),
          regoExpiry: f('regoExpiry'),
          insuranceProvider: f('insuranceProvider'),
          insuranceExpiry: f('insuranceExpiry'),
          warrantyExpiryDate: f('warrantyExpiryDate'),
          warrantyExpiryKm: f('warrantyExpiryKm'),
          notes: f('notes'),
          ...demoPlace(core, body, null),
          updatedAt: req.now(),
        })
        return { success: true }
      }
      case 'DELETE vehicles/:id': {
        if (!find()) notFound('Vehicle')
        state.fuel = state.fuel.filter((l) => l.vehicleId !== vid)
        state.services = state.services.filter((s) => s.vehicleId !== vid)
        state.vehicles = state.vehicles.filter((v) => v.id !== vid)
        return { success: true }
      }
      case 'GET vehicles/:id/fuel':
        return fuelOf()
      case 'POST vehicles/:id/fuel': {
        if (!body?.date || !body.odometer || !body.litres || body.costTotal == null) throw new ApiError(400, 'Date, odometer, litres and total cost are required')
        if (body.costTotal < 0) throw new ApiError(400, 'The total cost must be zero or more')
        const id = req.id()
        state.fuel.push({
          id,
          vehicleId: vid,
          date: body.date,
          odometer: body.odometer,
          litres: body.litres,
          costTotal: body.costTotal,
          costPerLitre: body.costPerLitre || body.costTotal / body.litres,
          station: body.station || null,
          isFullTank: body.isFullTank !== undefined ? (body.isFullTank ? 1 : 0) : 1,
          notes: body.notes || null,
          createdAt: req.now(),
        })
        bumpOdometer(find(), body.odometer, req.now())
        return { success: true, id }
      }
      case 'DELETE vehicles/:id/fuel/:id': {
        const fuelId = Number(parts[3])
        if (!state.fuel.some((l) => l.id === fuelId && l.vehicleId === vid)) notFound('Fuel log')
        state.fuel = state.fuel.filter((l) => l.id !== fuelId)
        return { success: true }
      }
      case 'GET vehicles/:id/services':
        return servicesOf()
      case 'POST vehicles/:id/services': {
        if (!body?.description || !body.date) throw new ApiError(400, 'Description and date are required')
        const id = req.id()
        state.services.push({
          id,
          vehicleId: vid,
          date: body.date,
          odometer: body.odometer || null,
          vendorId: body.vendorId || null,
          cost: body.cost || null,
          description: body.description,
          serviceType: body.serviceType || null,
          receiptUrl: body.receiptUrl || null,
          isDiy: body.isDiy ? 1 : 0,
          notes: body.notes || null,
          createdAt: req.now(),
        })
        if (body.odometer) bumpOdometer(find(), body.odometer, req.now())
        return { success: true, id }
      }
      case 'GET vehicles/:id/costs':
        if (!find()) notFound('Vehicle')
        return costSummary(
          state.fuel.filter((l) => l.vehicleId === vid),
          state.services.filter((s) => s.vehicleId === vid),
        )
      case 'GET vehicles/:id/fuel-analytics':
        return fuelAnalytics(
          state.fuel.filter((l) => l.vehicleId === vid),
          req.today,
        )
    }
    return NO_ROUTE
  },
})
