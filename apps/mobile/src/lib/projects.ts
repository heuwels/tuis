// Pure helpers for projects. They do not load React Native, so the unit tests
// can use them. itemCost and totalsOf are copies of the rules in
// src/lib/projects.ts on the server: change both copies together.
import type { ProjectHeader, ProjectItem, ProjectTotals } from '@/api/projects'

export const PROJECT_STATUSES = ['planning', 'ready', 'in_progress', 'on_hold', 'done', 'cancelled'] as const
export type ProjectStatus = (typeof PROJECT_STATUSES)[number]

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: 'Planning',
  ready: 'Ready',
  in_progress: 'In progress',
  on_hold: 'On hold',
  done: 'Done',
  cancelled: 'Cancelled',
}

export function statusLabel(status: string): string {
  return STATUS_LABELS[status as ProjectStatus] ?? status
}

export const SOURCE_LABELS = { owned: 'Owned', buy: 'Buy', hire: 'Hire', borrow: 'Borrow' } as const

/** The cost of an item, or null when it has no price. Owned and borrowed equipment costs nothing. */
export function itemCost(item: Pick<ProjectItem, 'kind' | 'quantity' | 'unitPrice' | 'source'>): number | null {
  if (item.kind !== 'material' && item.kind !== 'equipment') return null
  if (item.kind === 'equipment' && (item.source === 'owned' || item.source === 'borrow')) return 0
  if (item.unitPrice === null) return null
  return Math.round((item.quantity ?? 1) * item.unitPrice * 100) / 100
}

export function totalsOf(items: Pick<ProjectItem, 'kind' | 'cost' | 'done' | 'dropped'>[]): ProjectTotals {
  const t: ProjectTotals = { materials: 0, equipment: 0, total: 0, spent: 0, unpriced: 0, steps: 0, stepsDone: 0, openQuestions: 0 }
  for (const item of items) {
    if (item.dropped) continue
    if (item.kind === 'step') {
      t.steps++
      if (item.done) t.stepsDone++
    } else if (item.kind === 'question') {
      if (!item.done) t.openQuestions++
    } else if (item.cost === null) {
      t.unpriced++
    } else {
      if (item.kind === 'material') t.materials += item.cost
      else t.equipment += item.cost
      if (item.done) t.spent += item.cost
    }
  }
  const round = (n: number) => Math.round(n * 100) / 100
  t.materials = round(t.materials)
  t.equipment = round(t.equipment)
  t.total = round(t.materials + t.equipment)
  t.spent = round(t.spent)
  return t
}

/** Fill in the timeline fields. A server from before the timeline does not send them. */
export function withPlace<T extends ProjectHeader>(p: T): T {
  return { ...p, startDate: p.startDate ?? null, durationDays: p.durationDays ?? null, estimatedDays: p.estimatedDays ?? null, dependsOn: p.dependsOn ?? [] }
}

/** The items in the plan, in groups by section, in the order of the plan. */
export function bySection<T extends { section: string | null }>(items: T[]): { title: string | null; items: T[] }[] {
  const groups: { title: string | null; items: T[] }[] = []
  for (const item of items) {
    const last = groups.find((g) => g.title === item.section)
    if (last) last.items.push(item)
    else groups.push({ title: item.section, items: [item] })
  }
  return groups
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

/** "75 each", "1.5 tonne", "2", or "" with no quantity. */
export function quantityText(item: Pick<ProjectItem, 'quantity' | 'unit'>): string {
  if (item.quantity === null) return item.unit ?? ''
  return [trimNumber(item.quantity), item.unit].filter(Boolean).join(' ')
}

/**
 * The materials and the equipment that can go to a shopping list: the live
 * items that are not ticked, without the equipment that the household owns.
 * `chosen` has the items to buy. Hired and borrowed equipment starts unchosen.
 */
export function shoppingItems<T extends Pick<ProjectItem, 'id' | 'kind' | 'source' | 'done' | 'dropped' | 'removed'>>(project: { materials: T[]; equipment: T[] }): { materials: T[]; equipment: T[]; chosen: number[] } {
  const open = (i: T) => !i.dropped && !i.removed && !i.done
  const materials = project.materials.filter(open)
  const equipment = project.equipment.filter((i) => open(i) && i.source !== 'owned')
  const toBuy = equipment.filter((i) => i.source !== 'hire' && i.source !== 'borrow')
  return { materials, equipment, chosen: [...materials, ...toBuy].map((i) => i.id) }
}

/** The cost of the live materials and equipment by section, most first. Items with no section go under "Other". */
export function costBySection(items: ProjectItem[]): { label: string; value: number }[] {
  const map = new Map<string, number>()
  for (const item of items) {
    if (item.dropped || item.cost === null || item.cost === 0) continue
    if (item.kind !== 'material' && item.kind !== 'equipment') continue
    const label = item.kind === 'equipment' ? 'Equipment' : (item.section ?? 'Other')
    map.set(label, (map.get(label) ?? 0) + item.cost)
  }
  return [...map].map(([label, value]) => ({ label, value: Math.round(value * 100) / 100 })).sort((a, b) => b.value - a.value)
}

// ---------------------------------------------------------------- Markdown

/** The small part of Markdown that a plan uses: headings, paragraphs, lists and **bold**. */
export type Block =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }

export function parseMarkdown(source: string | null | undefined): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join(' ') })
    paragraph = []
  }
  for (const raw of (source ?? '').split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) {
      flush()
      continue
    }
    const heading = line.match(/^#{1,6}\s+(.*)$/)
    const bullet = line.match(/^[-*•]\s+(.*)$/)
    const numbered = line.match(/^\d+[.)]\s+(.*)$/)
    if (heading) {
      flush()
      blocks.push({ type: 'heading', text: heading[1] })
    } else if (bullet || numbered) {
      flush()
      const ordered = !!numbered
      const text = (bullet ?? numbered)![1]
      const last = blocks[blocks.length - 1]
      if (last?.type === 'list' && last.ordered === ordered) last.items.push(text)
      else blocks.push({ type: 'list', ordered, items: [text] })
    } else {
      const last = blocks[blocks.length - 1]
      // A line straight after a list item continues the item.
      if (!paragraph.length && last?.type === 'list' && /^\s{2,}/.test(raw)) last.items[last.items.length - 1] += ` ${line}`
      else paragraph.push(line)
    }
  }
  flush()
  return blocks
}

/** Split text into plain and **bold** runs. */
export function boldRuns(text: string): { text: string; bold: boolean }[] {
  const runs: { text: string; bold: boolean }[] = []
  const re = /\*\*(.+?)\*\*/g
  let at = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) runs.push({ text: text.slice(at, m.index), bold: false })
    runs.push({ text: m[1], bold: true })
    at = m.index + m[0].length
  }
  if (at < text.length) runs.push({ text: text.slice(at), bold: false })
  return runs
}

// ---------------------------------------------------------------- Timeline

const DAY = 86_400_000

/** The position of each bar of a timeline, as fractions of the full width. */
export function timelineBars(items: { label: string; start: string; end: string }[]) {
  if (items.length === 0) return { start: '', end: '', days: 0, bars: [] }
  const time = (d: string) => Date.parse(`${d}T00:00:00Z`)
  const start = items.reduce((m, i) => (i.start < m ? i.start : m), items[0].start)
  const end = items.reduce((m, i) => (i.end > m ? i.end : m), items[0].end)
  const days = Math.round((time(end) - time(start)) / DAY) + 1
  return {
    start,
    end,
    days,
    bars: items.map((i) => {
      const from = Math.round((time(i.start) - time(start)) / DAY)
      const length = Math.round((time(i.end) - time(i.start)) / DAY) + 1
      return { label: i.label, left: from / days, width: length / days, days: length }
    }),
  }
}

// ---------------------------------------------------------------- Diagrams

/** The height of an SVG for each unit of width, from its viewBox or its size. */
export function svgAspect(svg: string): number {
  const box = svg.match(/viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i)
  if (box) {
    const w = Number(box[1])
    const h = Number(box[2])
    if (w > 0 && h > 0) return h / w
  }
  const w = Number(svg.match(/<svg[^>]*\swidth\s*=\s*["']([\d.]+)/i)?.[1])
  const h = Number(svg.match(/<svg[^>]*\sheight\s*=\s*["']([\d.]+)/i)?.[1])
  return w > 0 && h > 0 ? h / w : 0.75
}

// ---------------------------------------------------------------- Item form

/** The text in the item form. Numbers stay as text until the person saves. */
export interface ItemDraft {
  name: string
  section: string
  body: string
  quantity: string
  unit: string
  unitPrice: string
  supplier: string
  url: string
  source: '' | 'owned' | 'buy' | 'hire' | 'borrow'
  duration: string
}

export const DRAFT_FIELDS: Record<ProjectItem['kind'], (keyof ItemDraft)[]> = {
  material: ['name', 'section', 'quantity', 'unit', 'unitPrice', 'supplier', 'url', 'body'],
  equipment: ['name', 'source', 'quantity', 'unit', 'unitPrice', 'supplier', 'url', 'body'],
  step: ['name', 'section', 'duration', 'body'],
  question: ['name', 'body'],
}

const NUMBER_FIELDS = new Set<keyof ItemDraft>(['quantity', 'unitPrice'])

export function draftFrom(item?: Partial<ProjectItem>): ItemDraft {
  const text = (v: string | null | undefined) => v ?? ''
  const num = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v))
  return {
    name: text(item?.name),
    section: text(item?.section),
    body: text(item?.body),
    quantity: num(item?.quantity),
    unit: text(item?.unit),
    unitPrice: num(item?.unitPrice),
    supplier: text(item?.supplier),
    url: text(item?.url),
    source: (item?.source ?? '') as ItemDraft['source'],
    duration: text(item?.duration),
  }
}

/**
 * The fields to send for a draft. With `before`, only the fields that
 * changed: the server marks each field that it gets as changed by the
 * household, and a push from Claude then keeps it.
 */
export function itemPayload(kind: ProjectItem['kind'], draft: ItemDraft, before?: Partial<ProjectItem>): { fields: Record<string, string | number | null> } | { error: string } {
  const fields: Record<string, string | number | null> = {}
  const old = before ? draftFrom(before) : null
  for (const field of DRAFT_FIELDS[kind]) {
    const raw = draft[field].trim()
    if (old && raw === old[field].trim()) continue
    if (field === 'name' && !raw) return { error: kind === 'question' ? 'Type the question.' : 'Type a name.' }
    if (NUMBER_FIELDS.has(field)) {
      if (!raw) {
        fields[field] = null
        continue
      }
      const n = Number(raw.replace(/[$,\s]/g, ''))
      if (!Number.isFinite(n) || n < 0) return { error: field === 'quantity' ? 'Type the quantity as a number.' : 'Type the price as a number.' }
      fields[field] = n
      continue
    }
    if (field === 'url' && raw && !/^https?:\/\//i.test(raw)) return { error: 'A link must start with http:// or https://.' }
    fields[field] = raw || null
  }
  return { fields }
}

const dollars = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "$126" for whole dollars, "$552.50" with cents. */
export function price(amount: number): string {
  return Number.isInteger(amount) ? dollars.format(amount) : cents.format(amount)
}
