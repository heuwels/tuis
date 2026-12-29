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

/** The middle of a shape of the drawing on the screen. The page must not scroll after this. */
async function middle(page: Page, selector: string) {
  const shape = page.getByTestId('site-drawing').locator(selector).first()
  await page.getByTestId('site-map').scrollIntoViewIfNeeded()
  const b = (await shape.boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, width: b.width }
}
const GUM = 'circle[r="2500"]'

test('a tree on the drawing can be moved, renamed and deleted', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Site plan')
  const card = page.getByTestId('site-selected')
  let gum = await middle(page, GUM)
  await page.mouse.click(gum.x, gum.y)
  await expect(card.getByTestId('map-name')).toHaveValue('Gum tree')

  // The buttons show with the drawing, with no scroll.
  await expect(card.getByTestId('map-save')).toBeInViewport({ ratio: 1 })

  // The tree is 5 m wide. Drag it left by half of that.
  gum = await middle(page, GUM)
  await page.mouse.move(gum.x, gum.y)
  await page.mouse.down()
  await page.mouse.move(gum.x - gum.width / 2, gum.y, { steps: 6 })
  await page.mouse.up()
  await expect(card.getByTestId('map-move')).toHaveText(/^Moved 2\.[45]\d m left$/)
  await card.getByRole('button', { name: 'Move down' }).click()
  await expect(card.getByTestId('map-move')).toHaveText(/^Moved 2\.[45]\d m left, 0\.10 m down$/)
  await card.getByTestId('map-name').fill('Old gum')
  await card.getByTestId('map-save').click()
  await expect(card).toBeHidden()
  await expect(page.getByTestId('feature-gum')).toContainText('Old gum')
  const after = await middle(page, GUM)
  expect(after.width).toBeCloseTo(gum.width, 0)

  // Select it at the new place, by the name on the drawing, and delete it.
  const name = await middle(page, 'text:text-is("Old gum")')
  await page.mouse.click(name.x, name.y)
  await expect(card.getByTestId('map-name')).toHaveValue('Old gum')
  await card.getByRole('button', { name: 'Delete Old gum' }).click()
  await expect(card).toBeHidden()
  await expect(page.getByTestId('feature-gum')).toHaveCount(0)

  await page.getByTestId('site-history').click()
  const history = page.getByRole('dialog', { name: 'History of the site' })
  await expect(history.getByText('Before: Delete gum')).toBeVisible()
  await history.getByRole('button', { name: 'Put back' }).first().click()
  await expect(page.getByTestId('feature-gum')).toContainText('Old gum')
})

test('Cancel puts a dragged thing back, and the boundary does not move', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Site plan')
  const card = page.getByTestId('site-selected')
  const gum = await middle(page, GUM)
  await page.mouse.click(gum.x, gum.y)
  await card.getByRole('button', { name: 'Move right' }).click()
  await expect(card.getByTestId('map-move')).toHaveText('Moved 0.10 m right')
  await card.getByTestId('map-cancel').click()
  await expect(card.getByTestId('map-move')).toHaveText('Drag it to move it.')
  await card.getByTestId('map-cancel').click()
  await expect(card).toBeHidden()

  const block = page.getByTestId('site-drawing').locator('polygon').filter({ visible: true })
  await page.getByTestId('site-map').scrollIntoViewIfNeeded()
  const edges = await block.evaluateAll((all) => all.map((p) => p.getBoundingClientRect()).sort((a, b) => b.height - a.height)[0].toJSON())
  await page.mouse.click(edges.x, edges.y + edges.height * 0.2)
  await expect(card.getByTestId('map-name')).toHaveValue('Block')
  await expect(card.getByText('The boundary stays in place.')).toBeVisible()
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

test('an appliance and a vehicle get a place on the site plan', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Appliances')
  await page.getByText('Lawn mower', { exact: true }).first().click()
  await page.getByTestId('edit-appliance').click()
  const form = page.getByRole('dialog', { name: 'Edit appliance' })
  await form.getByTestId('place-picker').getByRole('button', { name: 'Shed', exact: true }).click()
  await page.getByTestId('save-appliance').click()
  await expect(form).toBeHidden()
  await expect(page.getByText('On the site plan')).toBeVisible()

  await openArea(page, 'Vehicles')
  await page.getByText('Ute', { exact: true }).first().click()
  await page.getByTestId('edit-vehicle').click()
  const vehicle = page.getByRole('dialog', { name: 'Edit vehicle' })
  await vehicle.getByTestId('place-picker').getByRole('button', { name: 'Garage', exact: true }).click()
  await page.getByTestId('save-vehicle').click()
  await expect(vehicle).toBeHidden()

  await openArea(page, 'Site plan')
  await page.getByTestId('feature-garage').click()
  await expect(page.getByRole('dialog', { name: 'Garage' }).getByRole('link', { name: 'Open Ute' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('feature-shed').click()
  await page.getByRole('dialog', { name: 'Shed' }).getByRole('link', { name: 'Open Lawn mower' }).click()
  await expect(page.getByRole('heading', { name: 'Lawn mower' })).toBeVisible()
})

test('the photo moves under the drawing, and the history can put it back', async ({ page }) => {
  await startDemo(page)
  await openArea(page, 'Site plan')
  const chooser = page.waitForEvent('filechooser')
  await page.getByTestId('site-photo').click()
  await (await chooser).setFiles('assets/icon.png')
  await page.getByTestId('site-move-photo').click()

  const canvas = page.getByTestId('photo-canvas')
  const image = page.getByTestId('photo-image')
  const values = page.getByTestId('photo-values')
  await expect(image).toBeVisible()
  await expect(values).toHaveText('15.0 m wide, turned 0.0°')
  const from = (await image.boundingBox())!
  const area = (await canvas.boundingBox())!
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width / 2 + 40, area.y + area.height / 2 + 60, { steps: 5 })
  await page.mouse.up()
  const to = (await image.boundingBox())!
  expect(to.x - from.x).toBeCloseTo(40, 0)
  expect(to.y - from.y).toBeCloseTo(60, 0)

  await page.getByRole('button', { name: 'Make the photo larger' }).click()
  await page.getByRole('button', { name: 'Turn the photo right' }).click()
  await expect(values).toHaveText('15.1 m wide, turned 0.5°')

  // The view moves, and the values of the photo stay.
  await page.getByRole('button', { name: 'Zoom in' }).click()
  await page.getByRole('button', { name: 'Move the view' }).click()
  await page.mouse.move(area.x + area.width / 2, area.y + area.height / 2)
  await page.mouse.down()
  await page.mouse.move(area.x + area.width / 2 + 30, area.y + area.height / 2, { steps: 3 })
  await page.mouse.up()
  await expect(values).toHaveText('15.1 m wide, turned 0.5°')

  await page.getByTestId('photo-save').click()
  await expect(page.getByTestId('site-drawing')).toBeVisible()
  await page.getByTestId('site-move-photo').click()
  await expect(values).toHaveText('15.1 m wide, turned 0.5°')
  await page.getByTestId('photo-save').click()

  await page.getByTestId('site-history').click()
  const history = page.getByRole('dialog', { name: 'History of the site' })
  await expect(history.getByText('Before: Move the photo')).toHaveCount(1)
  await history.getByRole('button', { name: 'Put back' }).first().click()
  await expect(history).toBeHidden()
  await page.getByTestId('site-move-photo').click()
  await expect(values).toHaveText('15.0 m wide, turned 0.0°')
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

