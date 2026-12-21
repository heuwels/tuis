// Finds the numbers of a fill-up in the text of the photos. It is pure, so the
// tests call it with sample text. The person checks each number before the save.

export interface ReadFill {
  odometer: number | null
  litres: number | null
  costTotal: number | null
}

interface Num {
  value: number
  decimals: number
}

/** The numbers in a line. It leaves out dates, times and other groups such as "12.03.2026". */
function numbers(line: string): Num[] {
  const found: Num[] = []
  const text = line.replace(/(\d)[oO](?=[\d.,]|\b)/g, '$10')
  for (const [token] of text.matchAll(/\d[\d.,:/-]*/g)) {
    const t = token.replace(/[.,:/-]+$/, '')
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) {
      const plain = t.replace(/,/g, '')
      found.push({ value: Number(plain), decimals: plain.split('.')[1]?.length ?? 0 })
    } else if (/^\d+[.,]\d{1,3}$/.test(t)) found.push({ value: Number(t.replace(',', '.')), decimals: t.split(/[.,]/)[1].length })
    else if (/^\d+$/.test(t)) found.push({ value: Number(t), decimals: 0 })
  }
  return found
}

/** The longest distance between two fills that is likely. */
const MAX_GAP = 5000

/** The odometer in a photo of the dash. With the last odometer, it leaves out the trip meter and the range. */
export function readOdometer(lines: string[], last: number | null): number | null {
  const found: { value: number; km: boolean; digits: number }[] = []
  for (const raw of lines) {
    // Some dashes show gaps between the digits.
    const line = raw.replace(/(\d)\s+(?=\d)/g, '$1')
    const km = /\d\s*km\b(?!\s*\/)/i.test(line) || /\bodo/i.test(line)
    for (const n of numbers(line)) {
      const value = Math.floor(n.value)
      const digits = String(value).length
      if (digits >= 4 && digits <= 6 && n.decimals <= 1) found.push({ value, km, digits })
    }
  }
  if (last) {
    const next = found.filter((f) => f.value > last && f.value - last <= MAX_GAP).sort((a, b) => a.value - b.value)
    if (next.length) return next[0].value
    // A long time since the last fill. Accept only a number with "km" or "ODO".
    return found.find((f) => f.km && f.value > last)?.value ?? null
  }
  const labelled = found.filter((f) => f.km).sort((a, b) => b.value - a.value)
  if (labelled.length) return labelled[0].value
  const long = [...new Set(found.filter((f) => f.digits >= 5).map((f) => f.value))]
  return long.length === 1 ? long[0] : null
}

/** The litres and the total cost in a photo of the pump or the receipt. */
export function readPump(lines: string[]): Pick<ReadFill, 'litres' | 'costTotal'> {
  const all = lines.flatMap(numbers)
  // The price is in dollars (1.899) or in cents (189.9).
  const prices = all.flatMap((n) => (n.value >= 0.8 && n.value <= 4.5 && n.decimals >= 2 ? [n.value] : n.value >= 80 && n.value <= 450 && n.decimals <= 1 ? [n.value / 100] : []))
  const litres = all.filter((n) => n.decimals >= 2 && n.value >= 1 && n.value <= 250)
  const costs = all.filter((n) => n.decimals === 2)

  // Three numbers that agree (litres × price = cost) are almost certainly the right ones.
  let best: { litres: number; costTotal: number; off: number } | null = null
  for (const price of prices)
    for (const l of litres) {
      if (l.value === price) continue
      for (const c of costs) {
        if (c === l) continue
        const off = Math.abs(l.value * price - c.value)
        if (off <= 0.03 && (!best || off < best.off)) best = { litres: l.value, costTotal: c.value, off }
      }
    }
  if (best) return { litres: best.litres, costTotal: best.costTotal }

  // Else use the units: "45.23 L" and "$85.89", but not "$1.899/L".
  let volume: number | null = null
  let cost: number | null = null
  for (const line of lines) {
    const v = /(\d+[.,]\d{1,3})\s*(?:l|lt|ltr|litres?)\b/i.exec(line)
    if (v && volume === null) volume = Number(v[1].replace(',', '.'))
    for (const m of line.matchAll(/\$\s*(\d+[.,]\d{2})(?!\d)(?!\s*(?:\/|per)\s*l)/gi)) cost = Math.max(cost ?? 0, Number(m[1].replace(',', '.')))
  }
  return { litres: volume, costTotal: cost }
}

export function readFill(dash: string[], pump: string[], last: number | null): ReadFill {
  return { odometer: readOdometer(dash, last), ...readPump(pump) }
}
