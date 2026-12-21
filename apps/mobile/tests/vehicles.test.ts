import { beforeEach, describe, expect, it } from 'vitest'
import type { FuelAnalytics, FuelLog, Vehicle, VehicleCostSummary, VehicleWithDetails } from '@/api/vehicles'
import { blankFuel, draftPricePerLitre, expiryAlerts, expiryState, expiryText, fillEconomy, isIsoDate, monthLabel, parseNumber, recentStations, validateFuel, validateService, validateVehicle, vehicleDraft, blankService } from '@/components/vehicles/logic'
import { addDays, todayIso } from '@/lib/dates'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'
import { costSummary, fuelAnalytics } from '@/demo/vehicles'

let db: DemoDb
beforeEach(() => {
  db = seed()
})

const get = <T>(url: string) => handle(db, 'GET', url, undefined) as T

const log = (id: number, date: string, odometer: number, litres: number, costTotal: number, isFullTank = 1): FuelLog => ({
  id,
  vehicleId: 1,
  date,
  odometer,
  litres,
  costTotal,
  costPerLitre: costTotal / litres,
  station: null,
  isFullTank,
  notes: null,
  photos: null,
  clientId: null,
  createdAt: null,
})

describe('demo vehicles', () => {
  it('lists and searches vehicles', () => {
    expect(get<Vehicle[]>('/api/vehicles').length).toBeGreaterThanOrEqual(2)
    const found = get<Vehicle[]>('/api/vehicles?search=ranger')
    expect(found.map((v) => v.name)).toEqual(['Ute'])
    expect(get<Vehicle[]>('/api/vehicles?search=1ab2')).toHaveLength(1)
  })

  it('returns a vehicle with its fuel log and services, newest first', () => {
    const v = get<VehicleWithDetails>('/api/vehicles/1')
    expect(v.fuelLogs.length).toBeGreaterThan(10)
    expect(v.fuelLogs[0].date >= v.fuelLogs[1].date).toBe(true)
    expect(v.services[0].date >= v.services[1].date).toBe(true)
    expect(v.services[0]).toHaveProperty('vendorName')
    expect(v.currentOdometer).toBe(Math.max(...v.fuelLogs.map((l) => l.odometer)))
  })

  it('answers 404 for a vehicle that does not exist', () => {
    expect(() => get('/api/vehicles/999')).toThrow(/Vehicle not found/)
    expect(() => get('/api/vehicles/999/costs')).toThrow(/Vehicle not found/)
  })

  it('creates, changes and deletes a vehicle', () => {
    expect(() => handle(db, 'POST', '/api/vehicles', { make: 'Mazda' })).toThrow(/Name is required/)
    const { id } = handle(db, 'POST', '/api/vehicles', { name: 'Runabout', make: 'Mazda', year: 2015 }) as { id: number }
    expect(get<Vehicle[]>('/api/vehicles')[0].name).toBe('Runabout')
    handle(db, 'PUT', `/api/vehicles/${id}`, { name: '', model: 'CX-3' })
    const v = get<VehicleWithDetails>(`/api/vehicles/${id}`)
    expect(v.name).toBe('Runabout')
    expect(v.model).toBe('CX-3')
    // PUT clears the fields that the body leaves out, as the server does.
    expect(v.make).toBeNull()
    handle(db, 'DELETE', `/api/vehicles/${id}`, undefined)
    expect(() => get(`/api/vehicles/${id}`)).toThrow(/not found/)
    expect(() => handle(db, 'PUT', '/api/vehicles/999', { name: 'x' })).toThrow(/not found/)
  })

  it('adds a fuel entry, works out the price and moves the odometer', () => {
    expect(() => handle(db, 'POST', '/api/vehicles/1/fuel', { date: todayIso(), odometer: 1 })).toThrow(/required/)
    const before = get<VehicleWithDetails>('/api/vehicles/1')
    const odometer = before.currentOdometer! + 500
    const { id } = handle(db, 'POST', '/api/vehicles/1/fuel', { date: todayIso(), odometer, litres: 40, costTotal: 80, station: 'BP', isFullTank: false }) as { id: number }
    const after = get<VehicleWithDetails>('/api/vehicles/1')
    const added = after.fuelLogs.find((l) => l.id === id)!
    expect(added.costPerLitre).toBe(2)
    expect(added.isFullTank).toBe(0)
    expect(after.currentOdometer).toBe(odometer)
  })

  it('saves a fill with the same client ID one time', () => {
    const body = { date: todayIso(), odometer: 999000, litres: 40, costTotal: 80, clientId: 'x', photos: ['fuel/a.jpg'] }
    const first = handle(db, 'POST', '/api/vehicles/1/fuel', body)
    expect(handle(db, 'POST', '/api/vehicles/1/fuel', body)).toEqual(first)
    const saved = get<FuelLog[]>('/api/vehicles/1/fuel').filter((l) => l.clientId === 'x')
    expect(saved).toHaveLength(1)
    expect(saved[0].photos).toEqual(['fuel/a.jpg'])
  })

  it('deletes a fuel entry of the right vehicle only', () => {
    const v = get<VehicleWithDetails>('/api/vehicles/1')
    const fuelId = v.fuelLogs[0].id
    expect(() => handle(db, 'DELETE', `/api/vehicles/2/fuel/${fuelId}`, undefined)).toThrow(/Fuel log not found/)
    handle(db, 'DELETE', `/api/vehicles/1/fuel/${fuelId}`, undefined)
    expect(get<FuelLog[]>('/api/vehicles/1/fuel').some((l) => l.id === fuelId)).toBe(false)
  })

  it('adds a service', () => {
    expect(() => handle(db, 'POST', '/api/vehicles/1/services', { date: todayIso() })).toThrow(/Description and date are required/)
    handle(db, 'POST', '/api/vehicles/1/services', { date: todayIso(), description: 'New battery', cost: 210, isDiy: true })
    const services = get<{ description: string; isDiy: number }[]>('/api/vehicles/1/services')
    expect(services[0]).toMatchObject({ description: 'New battery', isDiy: 1 })
  })

  it('gives costs and fuel analytics', () => {
    const costs = get<VehicleCostSummary>('/api/vehicles/1/costs')
    expect(costs.totalCost).toBeCloseTo(costs.totalFuelCost + costs.totalServiceCost)
    expect(costs.avgFuelConsumption).toBeGreaterThan(3)
    const analytics = get<FuelAnalytics>('/api/vehicles/1/fuel-analytics')
    expect(analytics.monthlyData.length).toBeGreaterThan(3)
    expect(analytics.keyMetrics?.allTimePrice).toBeGreaterThan(1.5)
  })

  it('removes the fuel and services of a deleted vehicle', () => {
    handle(db, 'DELETE', '/api/vehicles/2', undefined)
    expect(get<FuelLog[]>('/api/vehicles/2/fuel')).toEqual([])
  })
})

describe('vehicle calculations', () => {
  const logs = [log(1, '2026-01-05', 1000, 40, 80), log(2, '2026-01-20', 1500, 20, 40, 0), log(3, '2026-02-03', 2000, 45, 90), log(4, '2026-02-20', 2600, 42, 84)]

  it('works out the economy from full tank to full tank', () => {
    const s = costSummary(logs, [{ cost: 100 }, { cost: null }])
    expect(s.totalKmTracked).toBe(1600)
    expect(s.totalServiceCost).toBe(100)
    // (20 + 45 + 42) L over (1000 + 600) km. The part fill counts with the next full tank.
    expect(s.avgFuelConsumption).toBeCloseTo((107 / 1600) * 100)
    expect(s.costPerKm).toBeCloseTo((294 + 100) / 1600)
  })

  it('needs two entries for analytics', () => {
    expect(fuelAnalytics([logs[0]], '2026-02-25')).toEqual({ monthlyData: [], keyMetrics: null, spendBreakdown: null })
  })

  it('buckets by month and compares this month with last month', () => {
    const a = fuelAnalytics(logs, '2026-02-25')
    expect(a.monthlyData.map((m) => m.month)).toEqual(['2026-01', '2026-02'])
    expect(a.monthlyData[0].distanceKm).toBe(500)
    expect(a.monthlyData[1].fuelEconomy).toBeCloseTo((107 / 1600) * 100)
    expect(a.spendBreakdown).toMatchObject({ currentMonth: '2026-02', previousMonth: '2026-01', currentSpend: 174, previousSpend: 120, spendDelta: 54 })
  })

  it('gives the economy of each fill', () => {
    const e = fillEconomy(logs)
    expect(e.has(1)).toBe(false)
    expect(e.has(2)).toBe(false)
    expect(e.get(3)).toEqual({ distance: 1000, economy: 6.5 })
  })

  it('lists recent stations once each', () => {
    const l = [{ ...logs[0], station: 'BP' }, { ...logs[1], station: 'Shell' }, { ...logs[2], station: 'bp' }]
    expect(recentStations(l)).toEqual(['bp', 'Shell'])
  })
})

describe('vehicle form helpers', () => {
  const today = '2026-06-01'

  it('reads typed numbers', () => {
    expect(parseNumber('1,234.5')).toBe(1234.5)
    expect(parseNumber(' $80 ')).toBe(80)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('abc')).toBeNull()
  })

  it('checks dates', () => {
    expect(isIsoDate('2026-02-28')).toBe(true)
    expect(isIsoDate('2026-02-30')).toBe(false)
    expect(isIsoDate('28/02/2026')).toBe(false)
  })

  it('shows the state of expiry dates', () => {
    expect(expiryState('2026-05-31', today)).toBe('expired')
    expect(expiryState('2026-06-20', today)).toBe('soon')
    expect(expiryState('2026-09-01', today)).toBe('ok')
    expect(expiryText('2026-05-29', today)).toBe('Expired 3 days ago')
    expect(expiryText('2026-06-13', today)).toBe('Due in 12 days')
    expect(expiryText('2027-03-01', today)).toBe('Mar 2027')
    expect(monthLabel('2026-03')).toBe('Mar 26')
  })

  it('lists the expiry dates that need attention', () => {
    const v = { ...(get<Vehicle[]>('/api/vehicles')[0] as Vehicle), regoExpiry: '2026-06-10', insuranceExpiry: '2026-05-01', warrantyExpiryDate: '2030-01-01' }
    expect(expiryAlerts(v, today).map((a) => a.label)).toEqual(['Insurance', 'Rego'])
  })

  it('checks a fuel entry', () => {
    const bad = validateFuel({ ...blankFuel(today), odometer: '12.5', litres: '0' })
    expect('errors' in bad && Object.keys(bad.errors).sort()).toEqual(['costTotal', 'litres', 'odometer'])
    const good = validateFuel({ ...blankFuel(today), odometer: '52,140', litres: '41.2', costTotal: '$82.36', station: ' BP ' })
    expect(good).toEqual({ body: { date: today, odometer: 52140, litres: 41.2, costTotal: 82.36, station: 'BP', isFullTank: true, notes: null } })
  })

  it('accepts fuel at no cost, but not a negative cost', () => {
    const free = { ...blankFuel(today), odometer: '52140', litres: '20', costTotal: '0' }
    expect(validateFuel(free)).toMatchObject({ body: { costTotal: 0 } })
    expect(draftPricePerLitre(free)).toBe(0)
    expect(validateFuel({ ...free, costTotal: '-1' })).toMatchObject({ errors: { costTotal: expect.any(String) } })
    expect(validateFuel({ ...free, costTotal: '' })).toMatchObject({ errors: { costTotal: expect.any(String) } })
  })

  it('checks a service', () => {
    expect('errors' in validateService(blankService(today))).toBe(true)
    expect(validateService({ ...blankService(today), description: 'Oil change', cost: '95' })).toMatchObject({ body: { description: 'Oil change', cost: 95, odometer: null } })
  })

  it('checks a vehicle and keeps the values of an existing one', () => {
    expect(validateVehicle(vehicleDraft())).toEqual({ errors: { name: 'Type a name for the vehicle.' } })
    const v = get<Vehicle[]>('/api/vehicles').find((x) => x.id === 1)!
    const result = validateVehicle(vehicleDraft(v))
    expect('body' in result && result.body).toMatchObject({ name: v.name, year: v.year, regoExpiry: v.regoExpiry, warrantyExpiryKm: v.warrantyExpiryKm })
    expect(validateVehicle({ ...vehicleDraft(v), regoExpiry: addDays(todayIso(), 1).replace(/-/g, '/') })).toMatchObject({ errors: { regoExpiry: expect.any(String) } })
  })
})
