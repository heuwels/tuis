import { expect, test, type Page } from '@playwright/test'

// The Projects area against the demo server: the sample plan, ticks, a
// changed price, a new item, the shopping list and a new project.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

async function openSample(page: Page) {
  await page.goto('/projects')
  await page.getByRole('button', { name: 'Move the shed and lay a patio' }).first().click()
  await expect(page.getByRole('heading', { name: 'Move the shed and lay a patio' })).toBeVisible()
}

test('the sample plan shows its cost, method and diagrams', async ({ page }) => {
  await startDemo(page)
  await openSample(page)
  await expect(page.getByTestId('project-total')).toHaveText('$1,082')
  await expect(page.getByText('Where the money goes')).toBeVisible()
  await expect(page.getByText('Does the new shed position need a permit or a setback from the fence?').first()).toBeVisible()

  await page.getByRole('button', { name: /^Method/ }).click()
  await expect(page.getByText('Lodge a Before You Dig Australia enquiry')).toBeVisible()
  // A step shows its diagram.
  await expect(page.getByTestId('diagram-cross-section')).toBeVisible()

  await page.getByRole('button', { name: /^Diagrams/ }).click()
  await expect(page.getByTestId('diagram-site-plan')).toBeVisible()
  await expect(page.getByTestId('diagram-schedule')).toBeVisible()
})

test('ticks, a changed price and a new material update the totals', async ({ page }) => {
  await startDemo(page)
  await openSample(page)
  await page.getByRole('button', { name: /^Materials/ }).click()

  await page.getByRole('checkbox', { name: 'Got it: Concrete pavers 400 × 400' }).click()
  await expect(page.getByRole('checkbox', { name: 'Got it: Concrete pavers 400 × 400' })).toBeChecked()
  await expect(page.getByText(/\$553 bought/)).toBeVisible()

  await page.getByTestId('project-item-pavers').click()
  const sheet = page.getByRole('dialog', { name: 'Change the material' })
  await sheet.getByTestId('project-item-unitPrice').fill('6')
  await page.getByTestId('project-item-save').click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('Changed by you')).toBeVisible()
  await expect(page.getByTestId('project-total')).toHaveText('$1,039')

  await page.getByTestId('project-add-material').click()
  const add = page.getByRole('dialog', { name: 'Add a material' })
  await add.getByTestId('project-item-name').fill('Weed mat')
  await add.getByTestId('project-item-quantity').fill('12')
  await add.getByTestId('project-item-unitPrice').fill('2')
  await page.getByTestId('project-item-save').click()
  await expect(add).toBeHidden()
  await expect(page.getByText('Added by you')).toBeVisible()
  await expect(page.getByTestId('project-total')).toHaveText('$1,063')
})

test('the materials and the equipment go to a shopping list', async ({ page }) => {
  await startDemo(page)
  await openSample(page)
  await page.getByTestId('project-shopping').click()
  const sheet = page.getByRole('dialog', { name: 'Add to shopping' })
  await expect(sheet.getByText('Road base')).toBeVisible()
  // Hired equipment starts unticked. Owned equipment is not in the list.
  await expect(sheet.getByRole('checkbox', { name: 'Plate compactor' })).not.toBeChecked()
  await expect(sheet.getByText('Wheelbarrow')).toHaveCount(0)
  await sheet.getByRole('checkbox', { name: 'Plate compactor' }).click()
  await page.getByTestId('project-shopping-add').click()
  await expect(sheet).toBeHidden()
  // A reload starts the demo again, so open Shopping in the app.
  await page.getByRole('link', { name: 'Shopping' }).or(page.getByRole('tab', { name: 'Shopping' })).first().click()
  await expect(page.getByText('Road base')).toBeVisible()
  await expect(page.getByText('Plate compactor')).toBeVisible()
})

test('a new project starts empty and asks for a plan from Claude', async ({ page }) => {
  await startDemo(page)
  await page.goto('/projects')
  await page.getByTestId('new-project').click()
  await page.getByTestId('project-title').fill('Paint the fence')
  await page.getByTestId('project-create').click()
  await expect(page.getByRole('heading', { name: 'Paint the fence' })).toBeVisible()
  await expect(page.getByText('Plan it with Claude')).toBeVisible()

  await page.getByTestId('project-edit').click()
  await page.getByRole('dialog', { name: 'Change the project' }).getByRole('button', { name: 'In progress' }).click()
  await page.getByTestId('project-budget').fill('400')
  await page.getByTestId('project-save').click()
  await expect(page.getByText('In progress').first()).toBeVisible()
  await expect(page.getByText('$400 under the budget')).toBeVisible()
})

test('the timeline shows the order, the dates and the cost', async ({ page }) => {
  await startDemo(page)
  await page.goto('/projects')
  await page.getByTestId('open-timeline').click()
  await expect(page.getByTestId('gantt')).toBeVisible()
  await expect(page.getByText('All done by')).toBeVisible()
  // The items of two projects, and the budgets of the other two.
  await expect(page.getByText('$1,802', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('After Move the shed and lay a patio')).toBeVisible()
  await expect(page.getByText('2 days late')).toBeVisible()
  await expect(page.getByText('When the money goes')).toBeVisible()

  await page.getByRole('button', { name: 'Open Replace the plinth boards' }).click()
  await expect(page.getByRole('heading', { name: 'Replace the plinth boards' })).toBeVisible()
  await expect(page.getByText('Do first')).toBeVisible()
  await expect(page.getByText('$1,332')).toBeVisible()
})

test('a project can wait for another project', async ({ page }) => {
  await startDemo(page)
  await openSample(page)
  await page.getByTestId('project-edit').click()
  const sheet = page.getByRole('dialog', { name: 'Change the project' })
  await expect(sheet.getByText('Do these projects first')).toBeVisible()
  // The boards wait for this project, so they cannot come first.
  await expect(sheet.getByRole('button', { name: 'Replace the plinth boards' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Clean and patch the gutters' }).click()
  await sheet.getByTestId('project-days').fill('5')
  await page.getByTestId('project-save').click()
  await expect(sheet).toBeHidden()
  await expect(page.getByRole('link', { name: /Clean and patch the gutters · done by/ })).toBeVisible()
  await expect(page.getByText('5 days', { exact: true })).toBeVisible()
})

test('the demo says that the PDF needs a server', async ({ page }) => {
  await startDemo(page)
  await openSample(page)
  await page.getByTestId('project-pdf').click()
  await expect(page.getByRole('alert')).toContainText('The demo can’t make a PDF')
})
