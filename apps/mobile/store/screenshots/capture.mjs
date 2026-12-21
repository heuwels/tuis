// Saves the raw screens for the store images, from the web build with the demo.
//   npm run build:web && node store/screenshots/capture.mjs
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const port = 18190
const url = `http://127.0.0.1:${port}/`

// The height leaves room for the status bar that compose.cjs draws.
const DEVICES = {
  phone: { viewport: { width: 440, height: 903 }, deviceScaleFactor: 3 },
  ipad: { viewport: { width: 1376, height: 1002 }, deviceScaleFactor: 2 },
}

const button = (page, name) => page.getByRole('button', { name, exact: true }).first()
const SCREENS = {
  '1-home': ['Home'],
  '2-chores': ['Chores'],
  '3-meals': ['Meals'],
  '4-shopping': ['Shopping'],
  '5-project': ['Projects', async (page) => {
    await page.getByRole('button', { name: 'Move the shed and lay a patio' }).first().click()
    await button(page, 'Site plan').click()
    await page.getByTestId('site-drawing').waitFor()
  }],
  '6-vehicle': ['Vehicles', async (page) => {
    await page.getByText('Family car', { exact: true }).first().click()
    await page.getByTestId('add-fuel').waitFor()
  }],
}

const server = spawn('node', ['e2e/serve.mjs', String(port)], { cwd: root, stdio: 'ignore' })
const browser = await chromium.launch()
try {
  for (let i = 0; i < 50 && !(await fetch(url).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100))
  await Promise.all(
    Object.entries(DEVICES).map(async ([device, options]) => {
      const page = await (await browser.newContext({ ...options, locale: 'en-AU', timezoneId: 'Australia/Sydney', colorScheme: 'light' })).newPage()
      // A fixed Tuesday morning, so that the images are the same each time.
      await page.clock.setFixedTime(new Date('2026-12-22T09:41:00+11:00'))
      for (const [name, [area, open]] of Object.entries(SCREENS)) {
        await page.goto(url)
        const demo = page.getByTestId('demo')
        const person = page.getByRole('button', { name: 'Sam' })
        await demo.or(person).first().waitFor()
        if (await demo.isVisible()) await demo.click()
        await person.click()
        await page.getByText(/Good (morning|afternoon|evening), Sam/).waitFor()
        const more = page.getByRole('tab', { name: 'More' })
        const tab = page.getByRole('tab', { name: area, exact: true })
        const link = page.getByRole('link', { name: area, exact: true }).first()
        if (area !== 'Home') {
          if (await tab.isVisible()) await tab.click()
          else {
            if (await more.isVisible()) await more.click()
            await link.click()
          }
        }
        if (open) await open(page)
        // Let the header and the drawing settle. Then hide the chip that marks the demo.
        await page.waitForTimeout(600)
        await page.evaluate(() => {
          for (const e of document.querySelectorAll('*')) if (e.childElementCount === 0 && e.textContent === 'Demo') e.parentElement.style.visibility = 'hidden'
        })
        await page.screenshot({ path: path.join(here, 'raw', `${device}-${name}.png`) })
        await page.evaluate(() => localStorage.clear())
      }
      console.log(device, 'saved')
    }),
  )
} finally {
  await browser.close()
  server.kill()
}
