// Pure helpers for the vehicle screens. No React Native imports, so the unit tests can load them.
import type { FuelLog, FuelWriteRequest, ServiceWriteRequest, Vehicle, VehicleWriteRequest } from '@/api/vehicles'
import { addDays, daysBetween, parseIsoDate, todayIso } from '@/lib/dates'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const aud = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' })
const audWhole = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', maximumFractionDigits: 0 })
const whole = new Intl.NumberFormat('en-AU', { maximumFractionDigits: 0 })

export const money = (v: number) => aud.format(v)
export const moneyWhole = (v: number) => audWhole.format(v)
export const perLitre = (v: number) => `$${v.toFixed(3)}/L`
export const km = (v: number) => `${whole.format(v)} km`
export const signedMoney = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${aud.format(Math.abs(v))}`

/** "12 Mar 2026" */
export function longDate(value: string): string {
  const d = parseIsoDate(value)
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "2026-03" → "Mar 26" */
export function monthLabel(yyyymm: string): string {
  const [y, m] = yyyymm.split('-').map(Number)
  return `${MONTHS[(m ?? 1) - 1]} ${String(y).slice(2)}`
}

/** "Toyota RAV4 2021" */
export function vehicleSubtitle(v: Pick<Vehicle, 'make' | 'model' | 'year'>): string {
  return [v.make, v.model, v.year].filter(Boolean).join(' ')
}

export type ExpiryState = 'expired' | 'soon' | 'ok'

/** The same rule as the old web UI: expired if the date is past, soon if it is within 30 days. */
export function expiryState(date: string, today: string = todayIso()): ExpiryState {
  if (date < today) return 'expired'
  if (date < addDays(today, 30)) return 'soon'
  return 'ok'
}

/** A short text for an expiry date, for example "Expired 3 days ago", "Due in 12 days" or "Mar 2027". */
export function expiryText(date: string, today: string = todayIso()): string {
  const state = expiryState(date, today)
  const diff = daysBetween(today, date)
  if (state === 'expired') return diff === -1 ? 'Expired yesterday' : `Expired ${-diff} days ago`
  if (state === 'soon') return diff === 0 ? 'Due today' : diff === 1 ? 'Due tomorrow' : `Due in ${diff} days`
  const d = parseIsoDate(date)
  return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** The expiry dates of a vehicle that need attention, worst first. */
export function expiryAlerts(v: Vehicle, today: string = todayIso()): { label: string; date: string; state: ExpiryState }[] {
  const items = [
    { label: 'Rego', date: v.regoExpiry },
    { label: 'Insurance', date: v.insuranceExpiry },
    { label: 'Warranty', date: v.warrantyExpiryDate },
  ]
  return items
    .filter((i): i is { label: string; date: string } => !!i.date)
    .map((i) => ({ ...i, state: expiryState(i.date, today) }))
    .filter((i) => i.state !== 'ok')
    .sort((a, b) => a.date.localeCompare(b.date))
}

/** Read a number that a person typed. Accepts "1,234.5" and "$80". Empty or bad text gives null. */
export function parseNumber(text: string): number | null {
  const clean = text.replace(/[\s,$]/g, '')
  if (!clean) return null
  const n = Number(clean)
  return Number.isFinite(n) ? n : null
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = parseIsoDate(value)
  return !Number.isNaN(d.getTime()) && `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === value
}

// ---------------------------------------------------------------- Fuel

export interface FuelDraft {
  date: string
  odometer: string
  litres: string
  costTotal: string
  station: string
  isFullTank: boolean
  notes: string
}

export type FuelErrors = Partial<Record<'date' | 'odometer' | 'litres' | 'costTotal', string>>

export function blankFuel(today: string = todayIso()): FuelDraft {
  return { date: today, odometer: '', litres: '', costTotal: '', station: '', isFullTank: true, notes: '' }
}

/** The price per litre of a draft, or null if the litres or the cost are missing. */
export function draftPricePerLitre(d: Pick<FuelDraft, 'litres' | 'costTotal'>): number | null {
  const litres = parseNumber(d.litres)
  const cost = parseNumber(d.costTotal)
  return litres !== null && cost !== null && litres > 0 ? cost / litres : null
}

/** Check a fuel draft. It gives the request body, or the errors. */
export function validateFuel(d: FuelDraft): { body: FuelWriteRequest } | { errors: FuelErrors } {
  const errors: FuelErrors = {}
  const odometer = parseNumber(d.odometer)
  const litres = parseNumber(d.litres)
  const costTotal = parseNumber(d.costTotal)
  if (!isIsoDate(d.date)) errors.date = 'Type the date as YYYY-MM-DD.'
  if (odometer === null || odometer <= 0 || !Number.isInteger(odometer)) errors.odometer = 'Type the odometer in whole km.'
  if (litres === null || litres <= 0) errors.litres = 'Type the litres.'
  // Zero is valid, for example for fuel from a jerry can that an earlier fill paid for.
  if (costTotal === null || costTotal < 0) errors.costTotal = 'Type the total cost.'
  if (Object.keys(errors).length) return { errors }
  return {
    body: {
      date: d.date,
      odometer: odometer!,
      litres: litres!,
      costTotal: costTotal!,
      station: d.station.trim() || null,
      isFullTank: d.isFullTank,
      notes: d.notes.trim() || null,
    },
  }
}

/** The fuel entry with the highest odometer. */
export function lastFill(logs: FuelLog[]): FuelLog | null {
  return logs.reduce<FuelLog | null>((best, l) => (!best || l.odometer > best.odometer ? l : best), null)
}

/** The stations of recent fills, newest first, with no repeats. */
export function recentStations(logs: FuelLog[], limit = 4): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const l of [...logs].sort((a, b) => b.date.localeCompare(a.date))) {
    const s = l.station?.trim()
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase())
      out.push(s)
    }
    if (out.length >= limit) break
  }
  return out
}

/** The distance and economy of each fill since the previous full tank, by fuel log ID. */
export function fillEconomy(logs: FuelLog[]): Map<number, { distance: number; economy: number }> {
  const result = new Map<number, { distance: number; economy: number }>()
  const sorted = [...logs].sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date))
  let lastFullOdo: number | null = null
  for (const l of sorted) {
    const full = l.isFullTank === 1
    if (lastFullOdo === null) {
      if (full) lastFullOdo = l.odometer
      continue
    }
    if (full) {
      const distance = l.odometer - lastFullOdo
      if (distance > 0) result.set(l.id, { distance, economy: (l.litres / distance) * 100 })
      lastFullOdo = l.odometer
    }
  }
  return result
}

// ---------------------------------------------------------------- Service

export interface ServiceDraft {
  date: string
  description: string
  serviceType: string | null
  odometer: string
  cost: string
  vendorId: number | null
  isDiy: boolean
  notes: string
}

export type ServiceErrors = Partial<Record<'date' | 'description' | 'odometer' | 'cost', string>>

export function blankService(today: string = todayIso()): ServiceDraft {
  return { date: today, description: '', serviceType: null, odometer: '', cost: '', vendorId: null, isDiy: false, notes: '' }
}

export function validateService(d: ServiceDraft): { body: ServiceWriteRequest } | { errors: ServiceErrors } {
  const errors: ServiceErrors = {}
  const odometer = parseNumber(d.odometer)
  const cost = parseNumber(d.cost)
  if (!isIsoDate(d.date)) errors.date = 'Type the date as YYYY-MM-DD.'
  if (!d.description.trim()) errors.description = 'Type what was done.'
  if (d.odometer.trim() && (odometer === null || odometer < 0 || !Number.isInteger(odometer))) errors.odometer = 'Type the odometer in whole km.'
  if (d.cost.trim() && (cost === null || cost < 0)) errors.cost = 'Type the cost as a number.'
  if (Object.keys(errors).length) return { errors }
  return {
    body: {
      date: d.date,
      description: d.description.trim(),
      serviceType: d.serviceType,
      odometer,
      cost,
      vendorId: d.vendorId,
      isDiy: d.isDiy,
      notes: d.notes.trim() || null,
    },
  }
}

// ---------------------------------------------------------------- Vehicle

export interface VehicleDraft {
  name: string
  make: string
  model: string
  year: string
  colour: string
  regoNumber: string
  regoState: string | null
  vin: string
  purchaseDate: string
  purchasePrice: string
  currentOdometer: string
  regoExpiry: string
  insuranceProvider: string
  insuranceExpiry: string
  warrantyExpiryDate: string
  warrantyExpiryKm: string
  notes: string
}

const s = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v))

export function vehicleDraft(v?: Vehicle): VehicleDraft {
  return {
    name: s(v?.name),
    make: s(v?.make),
    model: s(v?.model),
    year: s(v?.year),
    colour: s(v?.colour),
    regoNumber: s(v?.regoNumber),
    regoState: v?.regoState ?? null,
    vin: s(v?.vin),
    purchaseDate: s(v?.purchaseDate),
    purchasePrice: s(v?.purchasePrice),
    currentOdometer: s(v?.currentOdometer),
    regoExpiry: s(v?.regoExpiry),
    insuranceProvider: s(v?.insuranceProvider),
    insuranceExpiry: s(v?.insuranceExpiry),
    warrantyExpiryDate: s(v?.warrantyExpiryDate),
    warrantyExpiryKm: s(v?.warrantyExpiryKm),
    notes: s(v?.notes),
  }
}

export type VehicleErrors = Partial<Record<keyof VehicleDraft, string>>

const DATE_FIELDS = ['purchaseDate', 'regoExpiry', 'insuranceExpiry', 'warrantyExpiryDate'] as const
const INT_FIELDS = ['year', 'currentOdometer', 'warrantyExpiryKm'] as const

export function validateVehicle(d: VehicleDraft): { body: VehicleWriteRequest } | { errors: VehicleErrors } {
  const errors: VehicleErrors = {}
  if (!d.name.trim()) errors.name = 'Type a name for the vehicle.'
  for (const f of DATE_FIELDS) if (d[f].trim() && !isIsoDate(d[f].trim())) errors[f] = 'Type the date as YYYY-MM-DD.'
  for (const f of INT_FIELDS) {
    const n = parseNumber(d[f])
    if (d[f].trim() && (n === null || n < 0 || !Number.isInteger(n))) errors[f] = 'Type a whole number.'
  }
  const price = parseNumber(d.purchasePrice)
  if (d.purchasePrice.trim() && (price === null || price < 0)) errors.purchasePrice = 'Type the price as a number.'
  if (Object.keys(errors).length) return { errors }
  const text = (v: string) => v.trim() || null
  return {
    body: {
      name: d.name.trim(),
      make: text(d.make),
      model: text(d.model),
      year: parseNumber(d.year),
      colour: text(d.colour),
      regoNumber: text(d.regoNumber)?.toUpperCase() ?? null,
      regoState: d.regoState,
      vin: text(d.vin)?.toUpperCase() ?? null,
      purchaseDate: text(d.purchaseDate),
      purchasePrice: price,
      currentOdometer: parseNumber(d.currentOdometer),
      regoExpiry: text(d.regoExpiry),
      insuranceProvider: text(d.insuranceProvider),
      insuranceExpiry: text(d.insuranceExpiry),
      warrantyExpiryDate: text(d.warrantyExpiryDate),
      warrantyExpiryKm: parseNumber(d.warrantyExpiryKm),
      notes: text(d.notes),
    },
  }
}
