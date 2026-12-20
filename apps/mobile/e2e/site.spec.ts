import { expect, test, type Page } from '@playwright/test'

// The site plan, the inventory, and a project's changes to the site, against
// the demo server. A reload starts the demo again, so the tests move between
// areas inside the app.

async function startDemo(page: Page) {
  // On the web, Tuis asks with window.confirm. Accept each question.
  page.on('dialog', (d) => d.accept())
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

/** Open an area: from the side bar on a desktop, or from More on a phone. */
async function openArea(page: Page, label: string) {
  const more = page.getByRole('tab', { name: 'More' })
  if (await more.isVisible()) await more.click()
  await page.getByRole('link', { name: label, exact: true }).first().click()
}

test('the site plan shows the drawing, and a change can be undone', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Site plan')
  await expect(page.getByRole('heading', { name: '12 Wattle St' })).toBeVisible()
  await expect(page.getByTestId('site-drawing')).toBeVisible()
  await expect(page.getByTestId('feature-house')).toContainText('9.5 m × 14 m · 133 m² · 47 m around')
  await expect(page.getByTestId('feature-shed')).toContainText('Guessed')

  await page.getByTestId('feature-shed').click()
  const sheet = page.getByRole('dialog', { name: 'Shed' })
  await expect(sheet.getByText('Kept here')).toBeVisible()
  await expect(sheet.getByText('Wheelbarrow')).toBeVisible()
  await sheet.getByTestId('feature-name').fill('Garden shed')
  await sheet.getByRole('button', { name: 'Measured' }).click()
  await page.getByTestId('feature-save').click()
  await expect(sheet).toBeHidden()
  await expect(page.getByTestId('feature-shed')).toContainText('Garden shed')
  await expect(page.getByTestId('feature-shed')).not.toContainText('Guessed')

  await page.getByTestId('site-history').click()
  const history = page.getByRole('dialog', { name: 'History of the site' })
  await expect(history.getByText('Before: Change shed in the app')).toBeVisible()
  await history.getByRole('button', { name: 'Put back' }).first().click()
  await expect(history).toBeHidden()
  await expect(page.getByTestId('feature-shed')).toContainText('Guessed')
  await expect(page.getByTestId('feature-shed')).not.toContainText('Garden shed')
})

test('the inventory is grouped by place, and a new thing shows in its room', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Inventory')
  await expect(page.getByText('Cordless drill')).toBeVisible()
  await expect(page.getByRole('heading', { name: /^Garage/ })).toBeVisible()

  await page.getByRole('searchbox').or(page.getByLabel('Search the inventory')).first().fill('shelf 2')
  await expect(page.getByText('Spirit level 1200 mm')).toBeVisible()
  await expect(page.getByText('Wheelbarrow')).toBeHidden()
  await page.getByRole('searchbox').or(page.getByLabel('Search the inventory')).first().fill('')

  await page.getByTestId('inventory-add').click()
  const add = page.getByRole('dialog', { name: 'Add a thing' })
  await add.getByTestId('inventory-name').fill('Ladder')
  await add.getByRole('button', { name: 'Garage', exact: true }).click()
  await add.getByTestId('inventory-spot').fill('On the back wall')
  await page.getByTestId('inventory-save').click()
  await expect(add).toBeHidden()
  await expect(page.getByText('Ladder')).toBeVisible()

  await openArea(page, 'Site plan')
  await page.getByTestId('feature-garage').click()
  await expect(page.getByRole('dialog', { name: 'Garage' }).getByText('Ladder · On the back wall')).toBeVisible()
})

test('a project shows its changes on the site, and puts them in when done', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Projects')
  await page.getByRole('button', { name: 'Move the shed and lay a patio' }).first().click()
  await page.getByRole('button', { name: 'Site plan', exact: true }).click()
  await expect(page.getByText('New: Patio')).toBeVisible()
  await expect(page.getByText('Moves or changes: Shed')).toBeVisible()
  await expect(page.getByTestId('site-drawing')).toBeVisible()

  await page.getByTestId('project-apply-site').click()
  await expect(page.getByText('In the site plan', { exact: true })).toBeVisible()

  await openArea(page, 'Site plan')
  await expect(page.getByTestId('feature-patio')).toContainText('4 m × 3 m · 12 m²')
})

test('the open steps of a project become chores', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Projects')
  await page.getByRole('button', { name: 'Move the shed and lay a patio' }).first().click()
  await page.getByRole('button', { name: /^Method/ }).click()
  await page.getByTestId('project-chores').click()
  await page.getByTestId('chores-make').click()
  await expect(page.getByTestId('chores-outcome')).toContainText(/Tuis made \d+ chores/)
  await expect(page.getByTestId('chores-outcome')).toContainText('Lodge a Before You Dig Australia enquiry')
})

test('zooming in draws the labels at the same size on the screen', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Site plan')
  const drawing = page.getByTestId('site-drawing')
  const label = drawing.locator('text', { hasText: /^Gum tree$/ }).first()
  await expect(label).toBeVisible()
  const before = (await label.boundingBox())!.height
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom in' }).click()
  await expect(page.getByText('Zoom 3×. Scroll to move around.')).toBeVisible()
  // The drawing is three times as wide, but the text keeps its height.
  await expect.poll(async () => (await label.boundingBox())!.height).toBeLessThan(before * 1.3)
})

