// The vehicles that this device knows, so that the Quick refuel screen works
// with no reception.
import type { Vehicle } from '@/api/vehicles'
import { getItem, setItem } from '@/lib/storage'

export interface Car {
  id: number
  name: string
  odometer: number | null
}

const KEY_CARS = 'tuis:refuel:cars'
const KEY_LAST = 'tuis:refuel:last'

export const toCar = (v: Vehicle): Car => ({ id: v.id, name: v.name, odometer: v.currentOdometer })

export function rememberCars(server: string, cars: Car[]): void {
  setItem(KEY_CARS, JSON.stringify({ server, cars }))
}

export function knownCars(server: string): Car[] {
  try {
    const saved = JSON.parse(getItem(KEY_CARS) ?? 'null') as { server: string; cars: Car[] } | null
    return saved?.server === server && Array.isArray(saved.cars) ? saved.cars : []
  } catch {
    return []
  }
}

export const rememberLastCar = (id: number) => setItem(KEY_LAST, String(id))

/** The vehicle of the link, else the vehicle of the last fill, else the first one. */
export function pickCar(cars: Car[], linked: number | null): Car | null {
  const last = Number(getItem(KEY_LAST))
  return cars.find((c) => c.id === linked) ?? cars.find((c) => c.id === last) ?? cars[0] ?? null
}
