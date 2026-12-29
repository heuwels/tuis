// Pure logic for Activities. No React Native here, so the demo server and the
// unit tests can use it.
import type { Activity, ActivityInput, ImportActivity } from '@/api/together'
import { parseMedia } from './media'

export const ACTIVITY_CATEGORIES = ['location', 'activity', 'restaurant', 'dish', 'film'] as const
export const ACTIVITY_STATUSES = ['wishlist', 'planned', 'completed'] as const
export const ACTIVITY_PRIORITIES = ['low', 'medium', 'high'] as const
export const ACTIVITY_COSTS = ['low', 'medium', 'high', 'splurge'] as const
export const ACTIVITY_DURATIONS = ['quick', 'half-day', 'full-day', 'weekend', 'week+'] as const
export const ACTIVITY_SEASONS = ['any', 'spring', 'summer', 'fall', 'winter'] as const

export type ActivityCategory = (typeof ACTIVITY_CATEGORIES)[number]
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number]

export const CATEGORY_LABELS: Record<string, string> = {
  location: 'Place',
  // Not "Activity": the area has that name.
  activity: 'Outing',
  restaurant: 'Restaurant',
  dish: 'Dish',
  film: 'Film or show',
}

/** Plural labels for the filter chips. */
export const CATEGORY_FILTER_LABELS: Record<string, string> = {
  location: 'Places',
  activity: 'Outings',
  restaurant: 'Restaurants',
  dish: 'Dishes',
  film: 'Films',
}

export const STATUS_LABELS: Record<string, string> = {
  wishlist: 'Wishlist',
  planned: 'Planned',
  completed: 'Done',
}

export const PRIORITY_LABELS: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High' }

export const COST_LABELS: Record<string, string> = { low: '$', medium: '$$', high: '$$$', splurge: '$$$$' }
export const COST_LONG_LABELS: Record<string, string> = {
  low: '$ Budget',
  medium: '$$ Moderate',
  high: '$$$ Expensive',
  splurge: '$$$$ Splurge',
}

export const DURATION_LABELS: Record<string, string> = {
  quick: 'Quick',
  'half-day': 'Half day',
  'full-day': 'Full day',
  weekend: 'Weekend',
  'week+': 'A week or more',
}

// The server stores "fall". An Australian household says autumn.
export const SEASON_LABELS: Record<string, string> = {
  any: 'Any time',
  spring: 'Spring',
  summer: 'Summer',
  fall: 'Autumn',
  winter: 'Winter',
}

export const label = (map: Record<string, string>, value: string | null | undefined) => (value ? (map[value] ?? value) : '')

export const isIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T00:00:00`).getTime())

/** The tags of an activity as an array. The server keeps them as JSON text. */
export function parseTags(tags: string | null | undefined): string[] | null {
  if (!tags) return null
  try {
    const value = JSON.parse(tags)
    return Array.isArray(value) ? value.map(String) : [String(value)]
  } catch {
    return [tags]
  }
}

/** The full PUT body for an activity, with optional changes. PUT replaces every field. */
export function inputFromActivity(a: Activity, changes: Partial<ActivityInput> = {}): ActivityInput {
  return {
    title: a.title,
    category: a.category,
    imageUrl: a.imageUrl,
    notes: a.notes,
    status: a.status,
    url: a.url,
    location: a.location,
    estimatedCost: a.estimatedCost,
    duration: a.duration,
    season: a.season,
    priority: a.priority ?? 'medium',
    completedDate: a.completedDate,
    rating: a.rating,
    review: a.review,
    tags: parseTags(a.tags),
    // Text that this app cannot read stays on the server: undefined is not sent.
    media: a.media ? (parseMedia(a.media) ?? undefined) : null,
    ...changes,
  }
}

const STATUS_ORDER = ['planned', 'wishlist', 'completed']

/** Sections for the list: planned first, then the wishlist, then the things done. */
export function groupByStatus(list: Activity[]): { status: string; items: Activity[] }[] {
  const known = STATUS_ORDER.map((status) => ({ status, items: list.filter((a) => a.status === status) }))
  const other = list.filter((a) => !STATUS_ORDER.includes(a.status))
  if (other.length) known[1].items.push(...other)
  return known.filter((g) => g.items.length > 0)
}

export function summary(list: Activity[]) {
  return {
    total: list.length,
    wishlist: list.filter((a) => a.status === 'wishlist').length,
    planned: list.filter((a) => a.status === 'planned').length,
    completed: list.filter((a) => a.status === 'completed').length,
  }
}

// ---------------------------------------------------------------- Import

const oneOf = (list: readonly string[]) => list.join(', ')

/** The same checks as POST /api/together/import, so the app can show each problem. */
export function validateImportItem(item: Partial<ImportActivity> | null, index: number): string[] {
  const n = index + 1
  const errors: string[] = []
  if (!item || typeof item !== 'object') return [`Item ${n}: title is required`]
  if (!item.title || typeof item.title !== 'string' || !item.title.trim()) errors.push(`Item ${n}: title is required`)
  if (!item.category || !(ACTIVITY_CATEGORIES as readonly string[]).includes(item.category))
    errors.push(`Item ${n}: category must be one of: ${oneOf(ACTIVITY_CATEGORIES)}`)
  if (item.status && !(ACTIVITY_STATUSES as readonly string[]).includes(item.status))
    errors.push(`Item ${n}: status must be one of: ${oneOf(ACTIVITY_STATUSES)}`)
  if (item.priority && !(ACTIVITY_PRIORITIES as readonly string[]).includes(item.priority))
    errors.push(`Item ${n}: priority must be one of: ${oneOf(ACTIVITY_PRIORITIES)}`)
  if (item.estimatedCost && !(ACTIVITY_COSTS as readonly string[]).includes(item.estimatedCost))
    errors.push(`Item ${n}: estimatedCost must be one of: ${oneOf(ACTIVITY_COSTS)}`)
  if (item.duration && !(ACTIVITY_DURATIONS as readonly string[]).includes(item.duration))
    errors.push(`Item ${n}: duration must be one of: ${oneOf(ACTIVITY_DURATIONS)}`)
  if (item.season && !(ACTIVITY_SEASONS as readonly string[]).includes(item.season))
    errors.push(`Item ${n}: season must be one of: ${oneOf(ACTIVITY_SEASONS)}`)
  if (item.rating !== undefined && item.rating !== null) {
    const r = Number(item.rating)
    if (Number.isNaN(r) || r < 1 || r > 5) errors.push(`Item ${n}: rating must be between 1 and 5`)
  }
  return errors
}

export type ImportCheck = { ok: true; items: ImportActivity[] } | { ok: false; error: string; details?: string[] }

/** Read the import body: an object with an "activities" array, or an array. */
export function checkImport(body: unknown): ImportCheck {
  const items = Array.isArray(body) ? body : body && typeof body === 'object' && Array.isArray((body as { activities?: unknown }).activities) ? (body as { activities: unknown[] }).activities : null
  if (!items) return { ok: false, error: 'Invalid format. Expected { activities: [...] } or an array of activities.' }
  if (items.length === 0) return { ok: false, error: 'No activities to import' }
  const details = items.flatMap((item, i) => validateImportItem(item as Partial<ImportActivity>, i))
  if (details.length) return { ok: false, error: 'Validation failed', details }
  return { ok: true, items: items as ImportActivity[] }
}

/** Parse pasted text. Returns the body to send, or the problems to show. */
export function parseImportText(text: string): { body: unknown } | { errors: string[] } {
  if (!text.trim()) return { errors: ['Paste the JSON text of an export.'] }
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return { errors: ['This text is not valid JSON. Paste the full text of a JSON export.'] }
  }
  const check = checkImport(body)
  if (!check.ok) return { errors: check.details ?? [check.error] }
  return { body }
}

// ---------------------------------------------------------------- Export

export type ExportFormat = 'json' | 'csv' | 'markdown'

export function exportFilename(format: ExportFormat, today: string): string {
  return `activities-${today}.${format === 'markdown' ? 'md' : format}`
}

// The CSV and Markdown exports copy GET /api/together/export. The server sends
// them as plain text, and the app transport reads only JSON, so the app makes them.
const EXPORT_CATEGORY: Record<string, string> = {
  location: 'Locations',
  activity: 'Outings',
  restaurant: 'Restaurants',
  dish: 'Dishes to Make',
  film: 'Films & Shows',
}
const EXPORT_STATUS: Record<string, string> = { wishlist: 'Wishlist', planned: 'Planned', completed: 'Completed' }
const EXPORT_DURATION: Record<string, string> = {
  quick: 'Quick (< 2 hours)',
  'half-day': 'Half day',
  'full-day': 'Full day',
  weekend: 'Weekend',
  'week+': 'Week or more',
}
const EXPORT_SEASON: Record<string, string> = { any: 'Any time', spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' }

function escapeCsv(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return ''
  const s = String(value)
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s
}

export function activitiesToCsv(list: Activity[]): string {
  const headers = ['Title', 'Category', 'Status', 'Notes', 'URL', 'Location', 'Estimated Cost', 'Duration', 'Season', 'Priority', 'Rating', 'Completed Date', 'Review', 'Image URL', 'Created At']
  const rows = list.map((a) =>
    [
      a.title,
      label(EXPORT_CATEGORY, a.category),
      label(EXPORT_STATUS, a.status),
      a.notes,
      a.url,
      a.location,
      label(COST_LABELS, a.estimatedCost),
      label(EXPORT_DURATION, a.duration),
      label(EXPORT_SEASON, a.season),
      label(PRIORITY_LABELS, a.priority),
      a.rating ? '★'.repeat(a.rating) : '',
      a.completedDate ?? '',
      a.review,
      a.imageUrl,
      a.createdAt,
    ]
      .map(escapeCsv)
      .join(','),
  )
  return [headers.join(','), ...rows].join('\n')
}

const localDate = (value: string) => new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value).toLocaleDateString('en-AU')

export function activitiesToMarkdown(list: Activity[], now: Date = new Date()): string {
  const lines = ['# Activities', '', `*Exported ${now.toLocaleDateString('en-AU')}*`, '']
  for (const category of ACTIVITY_CATEGORIES) {
    const items = list.filter((a) => a.category === category)
    if (!items.length) continue
    lines.push(`## ${EXPORT_CATEGORY[category]}`, '')
    for (const status of ACTIVITY_STATUSES) {
      const statusItems = items.filter((a) => a.status === status)
      if (!statusItems.length) continue
      lines.push(`### ${EXPORT_STATUS[status]}`, '')
      for (const item of statusItems) {
        lines.push(`- ${status === 'completed' ? '[x]' : '[ ]'} **${item.title}**`)
        if (item.notes) lines.push(`  - ${item.notes}`)
        if (item.location) lines.push(`  - 📍 ${item.location}`)
        if (item.url) lines.push(`  - 🔗 ${item.url}`)
        if (item.estimatedCost) lines.push(`  - 💰 ${label(COST_LABELS, item.estimatedCost)}`)
        if (item.duration) lines.push(`  - ⏱️ ${label(EXPORT_DURATION, item.duration)}`)
        if (item.season && item.season !== 'any') lines.push(`  - 🗓️ Best in ${label(EXPORT_SEASON, item.season)}`)
        if (item.rating) lines.push(`  - ${'⭐'.repeat(item.rating)}`)
        if (item.completedDate) lines.push(`  - ✅ Completed: ${localDate(item.completedDate)}`)
        if (item.review) lines.push(`  - 💭 *${item.review}*`)
        lines.push('')
      }
    }
  }
  const s = summary(list)
  lines.push('---', '', '## Summary', '', `- **Total items:** ${s.total}`, `- **Completed:** ${s.completed}`, `- **Planned:** ${s.planned}`, `- **Wishlist:** ${s.wishlist}`)
  return lines.join('\n')
}
