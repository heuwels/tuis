import { expect, test, type Page } from '@playwright/test'

// Chores linked to appliances, and completions with details, against the demo server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

// The demo keeps its data in memory, so go to Chores in the app. A page load
// starts the demo again.
async function goToChores(page: Page) {
  await page.getByRole('tab', { name: 'Chores' }).or(page.getByRole('link', { name: 'Chores' })).first().click()
  await expect(page.getByTestId('new-chore')).toBeVisible()
}

async function openChore(page: Page, name: string) {
  if (!page.url().endsWith('/chores')) await goToChores(page)
  // Home stays in the page behind Chores and can show the same chore, so take the last one.
  await page.getByText(name, { exact: true }).last().click()
  return page.getByRole('dialog', { name })
}

test('a chore shows its appliance and opens it', async ({ page }) => {
  await startDemo(page)
  const sheet = await openChore(page, 'Clean the oven')
  await expect(sheet.getByTestId('chore-appliance')).toContainText('Oven')
  await sheet.getByTestId('chore-appliance').click()
  await expect(page.getByRole('heading', { name: 'Oven' })).toBeVisible()
})

test('a new chore can link to an appliance', async ({ page }) => {
  await startDemo(page)
  await goToChores(page)
  await page.getByTestId('new-chore').click()
  const form = page.getByRole('dialog', { name: 'New chore' })
  await form.getByTestId('chore-name').fill('E2E Clean the filter')
  await form.getByRole('button', { name: 'Kitchen', exact: true }).click()
  await form.getByRole('button', { name: 'Monthly', exact: true }).click()
  await form.getByRole('button', { name: 'Dishwasher (Kitchen)', exact: true }).click()
  await page.getByTestId('save-chore').click()
  await expect(form).toHaveCount(0)
  const sheet = await openChore(page, 'E2E Clean the filter')
  await expect(sheet.getByTestId('chore-appliance')).toContainText('Dishwasher')
})

test('a chore can be done with a person, a vendor and a cost', async ({ page }) => {
  await startDemo(page)
  const sheet = await openChore(page, 'Clean the gutters')
  await sheet.getByTestId('complete-with-details').click()
  await sheet.getByRole('button', { name: 'Alex', exact: true }).click()
  await sheet.getByRole('button', { name: 'Harbour Plumbing (Plumber)', exact: true }).click()
  await sheet.getByTestId('completion-cost').fill('180')
  await sheet.getByTestId('complete-with-details-save').click()
  await expect(page.getByRole('dialog', { name: 'Clean the gutters' })).toHaveCount(0)
  const again = await openChore(page, 'Clean the gutters')
  await expect(again.getByText('Last done')).toBeVisible()
  await expect(again.getByText('Never')).toHaveCount(0)
})

test('a future date is refused', async ({ page }) => {
  await startDemo(page)
  const sheet = await openChore(page, 'Clean the gutters')
  await sheet.getByTestId('complete-with-details').click()
  await sheet.getByTestId('completion-date').fill('2999-01-01')
  await sheet.getByTestId('complete-with-details-save').click()
  await expect(sheet.getByRole('alert')).toContainText('future')
})

test('a chore ticked by mistake can be taken back, and a second tap does not record it again', async ({ page }) => {
  await startDemo(page)
  await goToChores(page)
  await page.getByRole('button', { name: 'Mark Clean the oven as done' }).last().click()
  const tick = page.getByRole('button', { name: 'Mark Clean the oven as not done' }).last()
  await expect(tick).toBeVisible()

  // Cancel keeps it done.
  page.once('dialog', (d) => d.dismiss())
  await tick.click()
  await expect(tick).toBeVisible()

  page.once('dialog', (d) => d.accept())
  await tick.click()
  await expect(page.getByRole('button', { name: 'Mark Clean the oven as done' }).last()).toBeVisible()
})

test('chores link to an appliance from its page, without marking them as done', async ({ page }) => {
  await startDemo(page)
  await page.goto('/appliances')
  await page.getByRole('button', { name: 'Lawn mower', exact: true }).click()
  await page.getByTestId('link-chores').click()
  const sheet = page.getByRole('dialog', { name: 'Link chores' })
  await expect(sheet.getByRole('checkbox', { name: 'Mow the lawn' })).toBeChecked()
  await sheet.getByRole('checkbox', { name: 'Clean the gutters' }).click()
  await sheet.getByRole('checkbox', { name: 'Mow the lawn' }).click()
  await page.getByTestId('link-chores-save').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByText('Clean the gutters').filter({ visible: true }).first()).toBeVisible()

  await page.getByTestId('link-chores').click()
  await expect(sheet.getByRole('checkbox', { name: 'Clean the gutters' })).toBeChecked()
  await expect(sheet.getByRole('checkbox', { name: 'Mow the lawn' })).not.toBeChecked()
  await sheet.getByRole('button', { name: 'Close' }).click()

  await goToChores(page)
  await expect(page.getByRole('button', { name: 'Mark Clean the gutters as done' }).last()).toBeVisible()
})

test('the toast takes back a chore that was ticked', async ({ page }) => {
  await startDemo(page)
  await goToChores(page)
  await page.getByRole('button', { name: 'Mark Clean the oven as done' }).last().click()
  const toast = page.getByTestId('toast')
  await expect(toast).toContainText('Marked “Clean the oven” as done')
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(toast).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Mark Clean the oven as done' }).last()).toBeVisible()
})

test('the toast takes back a snooze and puts the old due date back', async ({ page }) => {
  await startDemo(page)
  const due = async () => {
    const sheet = await openChore(page, 'Clean the gutters')
    const text = await sheet.innerText()
    return { sheet, text }
  }
  const before = await due()
  await before.sheet.getByRole('button', { name: '2 weeks' }).click()
  const toast = page.getByTestId('toast')
  await expect(toast).toContainText('Snoozed “Clean the gutters” for 2 weeks')
  const snoozed = await due()
  expect(snoozed.text).not.toBe(before.text)
  await snoozed.sheet.getByRole('button', { name: 'Close' }).click()
  await toast.getByRole('button', { name: 'Undo' }).click()
  await expect(async () => {
    const after = await due()
    await after.sheet.getByRole('button', { name: 'Close' }).click()
    expect(after.text).toBe(before.text)
  }).toPass({ timeout: 10_000 })
})
