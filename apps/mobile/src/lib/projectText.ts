// The words, the groups and the small Markdown of a project. The app shows them
// on the screen, and the server prints them in the PDF. This file has an exact
// copy: src/lib/projectText.ts on the server and apps/mobile/src/lib/projectText.ts
// in the app. Change both together. A server test fails when they differ.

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
export function quantityText(item: { quantity: number | null; unit: string | null }): string {
  if (item.quantity === null) return item.unit ?? ''
  return [trimNumber(item.quantity), item.unit].filter(Boolean).join(' ')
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

const dollars = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "$126" for whole dollars, "$552.50" with cents. */
export function price(amount: number): string {
  return Number.isInteger(amount) ? dollars.format(amount) : cents.format(amount)
}
