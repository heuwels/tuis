import { expect, test, type Page } from '@playwright/test'

// The Quick refuel screen. The web has no photo step, so the form opens first.

async function fillForm(page: Page, odometer = '999999') {
  await page.getByTestId('fuel-litres').fill('40')
  await page.getByTestId('fuel-cost').fill('80')
  await page.getByTestId('fuel-odometer').fill(odometer)
}

test('a quick refuel in the demo saves and shows the fuel economy', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
  await page.goto('/vehicles')
  await page.getByTestId('quick-refuel').click()
  await expect(page.getByRole('heading', { name: 'Quick refuel' })).toBeVisible()
  await page.getByRole('button', { name: 'Ute' }).click()
  await page.getByTestId('save-refuel').click()
  await expect(page.getByText('Type the litres.')).toBeVisible()
  await fillForm(page)
  await page.getByTestId('save-refuel').click()
  await expect(page.getByText('Fill-up saved')).toBeVisible()
  await expect(page.getByText(/^Over [\d,]+ km since the last full tank$/)).toBeVisible()
  await page.getByRole('button', { name: 'Open the fuel log' }).click()
  await expect(page.getByRole('heading', { name: 'Ute' })).toBeVisible()
  await expect(page.getByText('$80.00').filter({ visible: true }).first()).toBeVisible()
})

const HOME = 'http://tuis.test'
const vehicle = (id: number, name: string, currentOdometer: number) => ({ id, name, currentOdometer })

test('a fill-up with no server stays on the device, and goes to the server later', async ({ page, baseURL }) => {
  let online = true
  const posts: { path: string; body: Record<string, unknown> }[] = []
  await page.route(`${HOME}/**`, async (route) => {
    if (!online) return route.abort()
    const headers = { 'access-control-allow-origin': baseURL!, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-allow-credentials': 'true' }
    const request = route.request()
    const path = new URL(request.url()).pathname
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (request.method() === 'POST') {
      posts.push({ path, body: request.postDataJSON() })
      return route.fulfill({ status: 201, headers, json: { success: true, id: 1 } })
    }
    if (path === '/api/vehicles') return route.fulfill({ headers, json: [vehicle(1, 'Corolla', 150000), vehicle(2, 'Hilux', 210000)] })
    return route.fulfill({ headers, json: { ...vehicle(2, 'Hilux', 210000), services: [], fuelLogs: [] } })
  })
  await page.goto('/')
  await page.evaluate((server) => {
    localStorage.setItem('tuis:mode', 'server')
    localStorage.setItem('tuis:server', server)
  }, HOME)

  // The link of an NFC tag chooses the vehicle. This visit also keeps the list of vehicles.
  await page.goto('/refuel?vehicle=2')
  await expect(page.getByText('Last fill: 210,000 km.')).toBeVisible()

  online = false
  await page.reload()
  await expect(page.getByRole('button', { name: 'Corolla' })).toBeVisible()
  await fillForm(page, '210500')
  await expect(page.getByText('500 km since the last fill (210,000 km).')).toBeVisible()
  await page.getByTestId('save-refuel').click()
  await expect(page.getByText('Saved on this device')).toBeVisible()
  expect(posts).toHaveLength(0)

  online = true
  await page.goto('/refuel')
  await expect.poll(() => posts.length).toBe(1)
  expect(posts[0].path).toBe('/api/vehicles/2/fuel')
  expect(posts[0].body).toMatchObject({ odometer: 210500, litres: 40, costTotal: 80, isFullTank: true, photos: [] })
  expect(posts[0].body.clientId).toBeTruthy()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tuis:refuel:queue'))).toBe('[]')
})
