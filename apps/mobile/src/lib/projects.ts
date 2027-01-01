// Pure helpers for projects. They do not load React Native, so the unit tests
// can use them. itemCost and totalsOf are copies of the rules in
// src/lib/projects.ts on the server: change both copies together.
import type { ProjectHeader, ProjectItem, ProjectTotals } from '@/api/projects'

export * from './projectText'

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
