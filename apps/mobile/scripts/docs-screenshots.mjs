// Saves the screenshots of the README in docs/screenshots, from the web build
// with the demo. Run it in apps/mobile:
//   npm run build:web && node scripts/docs-screenshots.mjs [part of a name ...]
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = process.env.SHOTS_DIR ?? path.resolve(root, '../../docs/screenshots')
const port = 18195
const url = `http://127.0.0.1:${port}`

const DESKTOP = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1 }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }
// A fixed Tuesday morning, so that the images are the same each time.
const NOW = new Date('2026-12-22T09:41:00+11:00')
const MAX_HEIGHT = 6000
const AT_ONCE = 5

/** Click the first match that is on the screen in front. The other areas stay in the page behind it. */
async function clickFront(locator) {
  for (let i = 0; i < 50; i++) {
    for (const match of await locator.filter({ visible: true }).all()) {
      const inFront = await match.evaluate((e) => {
        e.scrollIntoView({ block: 'center' })
        const r = e.getBoundingClientRect()
        return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      }, null, { timeout: 1000 }).catch(() => false)
      // A screen that slides away can move the match, so look again.
      if (inFront && (await match.click({ timeout: 1000 }).then(() => true, () => false))) return
    }
    await locator.page().waitForTimeout(100)
  }
  throw new Error(`Nothing in front matches ${locator}`)
}
const button = (name) => (page) => clickFront(page.getByRole('button', { name, exact: typeof name === 'string' }))
const id = (testId) => (page) => clickFront(page.getByTestId(testId))
const area = (name) => async (page) => {
  const tab = page.getByRole('tab', { name, exact: true })
  const more = page.getByRole('tab', { name: 'More', exact: true })
  if (await tab.isVisible()) return tab.click()
  if (await more.isVisible()) await more.click()
  await clickFront(page.getByRole('link', { name, exact: true }))
}
const PROJECT = 'Move the shed and lay a patio'
const project = (tab) => [area('Projects'), button(PROJECT), ...(tab ? [button(tab)] : [])]

/**
 * The steps to each screen, from Home.
 *   phone: a phone in place of a computer
 *   full:  the full length of the page, not only the first screen
 */
const SHOTS = {
  '01-dashboard': { steps: [] },
  '01-dashboard-dark': { steps: [], dark: true },
  '01-dashboard-mobile': { steps: [], phone: true },
  '02-tasks': { steps: [area('Chores')] },
  '02-tasks-mobile': { steps: [area('Chores')], phone: true },
  '03-shopping': { steps: [area('Shopping')] },
  '03-shopping-mobile': { steps: [area('Shopping')], phone: true },
  '03-shopping-offline-mobile': { steps: [area('Shopping')], phone: true, offline: true },
  '04-meals': { steps: [area('Meals')] },
  '04-meals-mobile': { steps: [area('Meals')], phone: true },
  '05-recipes': { steps: [area('Recipes'), button('Spaghetti bolognese')], full: true },
  '05-cook-mobile': { steps: [area('Recipes'), button('Spaghetti bolognese'), id('cook'), id('cook-next')], phone: true },
  '06-appliances': { steps: [area('Appliances')], full: true },
  '07-vendors': { steps: [area('Vendors')] },
  '08-quotes': { steps: [area('Quotes')], full: true },
  '08-quotes-mobile': { steps: [area('Quotes')], phone: true },
  '09-together': { steps: [area('Activities')] },
  '09-together-mobile': { steps: [area('Activities')], phone: true },
  '10-stats': { steps: [area('Stats')] },
  '10-stats-full': { steps: [area('Stats')], full: true },
  '10-stats-mobile': { steps: [area('Stats')], phone: true },
  '11-settings': { steps: [area('Settings')] },
  '12-vehicles': { steps: [area('Vehicles'), button('Family car')] },
  '12-vehicles-full': { steps: [area('Vehicles'), button('Family car')], full: true },
  '12-vehicles-mobile': { steps: [area('Vehicles'), button('Family car')], phone: true },
  '12-refuel-mobile': {
    // The form slides over the list, which has a button with the same name.
    steps: [area('Vehicles'), id('quick-refuel'), (page) => page.waitForTimeout(800), button('Ute'), async (page) => {
      await page.getByTestId('fuel-litres').fill('61.2')
      await page.getByTestId('fuel-cost').fill('110.10')
      await page.getByTestId('fuel-odometer').fill('137742')
    }],
    phone: true,
  },
  '13-finance': { steps: [area('Finance')], full: true },
  '13-recurring': { steps: [area('Finance'), id('finance-recurring')], full: true },
  '13-recurring-cost': { steps: [area('Finance'), id('finance-recurring'), button('Home insurance')], full: true },
  '13-property': { steps: [area('Finance'), id('finance-property'), button(/Wattle/)], full: true },
  '13-expenses': { steps: [area('Finance'), id('finance-expenses')], full: true },
  '14-more-mobile': { steps: [area('More')], phone: true, full: true },
  '15-projects': { steps: project(), full: true },
  '15-project-materials': { steps: project(/^Materials/), full: true },
  '15-project-method': { steps: project(/^Method/), full: true },
  '15-project-site': { steps: project('Site plan'), full: true },
  '15-timeline': { steps: [area('Projects'), id('open-timeline')], full: true },
  '15-timeline-mobile': { steps: [area('Projects'), id('open-timeline')], phone: true },
  '16-site': { steps: [area('Site plan')], full: true },
  '17-inventory': { steps: [area('Inventory')], full: true },
  '18-contacts': { steps: [area('Contacts'), button('Nina Patel')] },
}

async function openDemo(page) {
  await page.goto(url)
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
}

/** A phone that has its lists and two changes, and that cannot reach its server. */
async function openOffline(page) {
  const server = 'https://tuis.example'
  await page.route(`${server}/**`, (route) => route.abort())
  await page.goto(url)
  await page.evaluate((server) => {
    const item = (id, listId, name, quantity, checked = false) => ({ id, listId, name, quantity, checked, sortOrder: 0, addedBy: 1, createdAt: null })
    const groceries = [item(1, 1, 'milk', '2'), item(2, 1, 'eggs', '12'), item(3, 1, 'sourdough', null), item(4, 1, 'beef mince', '500g'), item(5, 1, 'tomatoes', '6'), item(6, 1, 'coffee', null, true)]
    const hardware = [item(7, 2, 'wood screws', '1 pack')]
    const list = (id, name, color, items) => ({ id, name, color, sortOrder: id, createdAt: null, updatedAt: null, items })
    const lists = [list(1, 'Groceries', '#22c55e', groceries), list(2, 'Hardware', '#f97316', hardware)]
    const entries = [
      [['users'], [{ id: 1, name: 'Sam', color: '#3b82f6', createdAt: null }]],
      [['households', 1], [{ id: 1, name: 'Our home', createdAt: null }]],
      [['shopping', 'lists'], lists.map(({ items, ...l }) => ({ ...l, itemCount: items.length, checkedCount: items.filter((i) => i.checked).length }))],
      ...lists.map((l) => [['shopping', 'list', l.id], l]),
    ]
    const change = (n, more) => ({ id: `shot-${n}`, server, listId: 1, ...more })
    const queue = [change(1, { kind: 'edit', itemId: 1, name: 'milk', patch: { checked: true } }), change(2, { kind: 'edit', itemId: 2, name: 'eggs', patch: { checked: true } }), change(3, { kind: 'add', itemId: -1, name: 'lemons', quantity: '3', addedBy: 1 })]
    const values = { 'tuis:mode': 'server', 'tuis:server': server, 'tuis:user': '1', 'tuis:offline': JSON.stringify({ server, entries }), 'tuis:shopping:queue': JSON.stringify(queue) }
    for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value)
  }, server)
  await page.reload()
  await page.getByRole('tab', { name: 'Shopping' }).waitFor()
}

/** Make the window as tall as the page that scrolls. */
async function fitHeight(page) {
  // The second pass is for charts that change size with the window.
  for (let pass = 0; pass < 2; pass++) {
    const more = await page.evaluate(() => {
      const hidden = [...document.querySelectorAll('*')]
        .filter((e) => e.checkVisibility({ visibilityProperty: true }) && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY))
        .filter((e) => {
          // Only the screen in front. The other areas stay behind it.
          const r = e.getBoundingClientRect()
          return e.contains(document.elementFromPoint(r.x + r.width / 2, r.y + Math.min(r.height, innerHeight - r.y) / 2))
        })
        .map((e) => e.scrollHeight - e.clientHeight)
      return Math.max(0, ...hidden)
    })
    const { width, height } = page.viewportSize()
    if (more > 0) await page.setViewportSize({ width, height: Math.min(height + more, MAX_HEIGHT) })
    await page.waitForTimeout(400)
  }
}

async function shoot(browser, name, { steps, phone, full, dark, offline }) {
  const context = await browser.newContext({ ...(phone ? PHONE : DESKTOP), locale: 'en-AU', timezoneId: 'Australia/Sydney', colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' })
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  try {
    await page.clock.setFixedTime(NOW)
    if (offline) await openOffline(page)
    else {
      await openDemo(page)
      await page.getByText(/Good (morning|afternoon|evening), Sam/).waitFor()
    }
    for (const step of steps) await step(page)
    if (offline) await page.getByText('Tuis can’t reach your server').waitFor()
    await page.waitForTimeout(700)
    if (full) await fitHeight(page)
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.activeElement?.blur())
    await page.screenshot({ path: path.join(out, `${name}.png`) })
  } finally {
    await context.close()
  }
}

const only = process.argv.slice(2)
const names = Object.keys(SHOTS).filter((n) => only.length === 0 || only.some((o) => n.includes(o)))
const failed = []
const server = spawn('node', ['e2e/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' })
const browser = await chromium.launch()
try {
  for (let i = 0; i < 50 && !(await fetch(url).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100))
  const queue = [...names]
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let name = queue.shift(); name; name = queue.shift()) {
        await shoot(browser, name, SHOTS[name]).catch((e) => failed.push(`${name}: ${e.message}`))
      }
    }),
  )
} finally {
  await browser.close()
  server.kill()
}
console.log(`${names.length - failed.length} saved in ${out}`)
if (failed.length > 0) {
  console.error(failed.join('\n\n'))
  process.exit(1)
}
