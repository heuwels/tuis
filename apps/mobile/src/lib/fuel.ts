// The fuel economy between full tanks. The app has an exact copy of this file
// in apps/mobile/src/lib/fuel.ts. Change both files together.

export interface Fill {
  id: number
  date: string
  odometer: number
  litres: number
  /** 1 for a full tank, 0 for a part fill. */
  isFullTank: number | null
}

export interface TankSpan<T extends Fill> {
  /** The full tank at the end of the span. */
  fill: T
  /** The distance since the full tank before it. */
  distance: number
  /** All the fuel after the full tank before it: the part fills and this fill. */
  litres: number
}

/**
 * The spans between two full tanks. A part fill has no span of its own. Its
 * litres go to the next full tank, because the car used that fuel too.
 */
export function tankSpans<T extends Fill>(fills: T[]): TankSpan<T>[] {
  const sorted = [...fills].sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date) || a.id - b.id)
  const spans: TankSpan<T>[] = []
  let start: number | null = null
  let litres = 0
  for (const fill of sorted) {
    const full = fill.isFullTank === 1
    if (start !== null) {
      litres += fill.litres
      const distance = fill.odometer - start
      if (full && distance > 0) spans.push({ fill, distance, litres })
    }
    if (full) {
      start = fill.odometer
      litres = 0
    }
  }
  return spans
}

/** Litres per 100 km. */
export const per100km = (litres: number, distance: number) => (litres / distance) * 100
