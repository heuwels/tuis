import { expect, test, type Page } from '@playwright/test'

// Activities on the demo server. The address is still /together.

async function openTogether(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
  await page.goto('/together')
  await expect(page.getByRole('heading', { name: 'Activities' }).first()).toBeVisible()
  await expect(page.getByText('Our list')).toBeVisible()
}

test('a new idea shows on the list', async ({ page }) => {
  await openTogether(page)
  await page.getByTestId('new-activity').click()
  const sheet = page.getByRole('dialog', { name: 'Add an idea' })
  await sheet.getByTestId('activity-title').fill('E2E Picnic')
  await sheet.getByRole('button', { name: 'Place', exact: true }).click()
  await page.getByTestId('save-activity').click()
  await expect(page.getByRole('button', { name: 'E2E Picnic' })).toBeVisible()
})

test('the category chips filter the list', async ({ page }) => {
  await openTogether(page)
  await page.getByRole('button', { name: 'Films', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Watch The Dish' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Make laksa from scratch' })).toHaveCount(0)
})

test('an idea can be marked as done with a review', async ({ page }) => {
  await openTogether(page)
  await page.getByRole('button', { name: 'Make laksa from scratch' }).click()
  await page.getByTestId('activity-done').click()
  const sheet = page.getByRole('dialog', { name: 'We did it' })
  await sheet.getByRole('button', { name: 'Rate 5 of 5' }).click()
  await sheet.getByTestId('activity-review').fill('Worth the effort')
  await page.getByTestId('save-activity').click()
  await expect(page.getByText('Worth the effort')).toBeVisible()
  await expect(page.getByRole('img', { name: '5 of 5 stars' }).first()).toBeVisible()
})

test('pasted JSON imports new ideas', async ({ page }) => {
  await openTogether(page)
  await page.getByRole('button', { name: 'Import or export' }).click()
  await page.getByTestId('import-text').fill('[{"title":"E2E Imported film","category":"film"}]')
  await page.getByTestId('import-activities').click()
  await expect(page.getByText('Imported 1 item.')).toBeVisible()
  await page.getByRole('dialog', { name: 'Import or export' }).getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('button', { name: 'E2E Imported film' })).toBeVisible()
})

test('the import shows each problem in bad JSON', async ({ page }) => {
  await openTogether(page)
  await page.getByRole('button', { name: 'Import or export' }).click()
  await page.getByTestId('import-text').fill('[{"title":"","category":"boat"}]')
  await page.getByTestId('import-activities').click()
  await expect(page.getByText('Item 1: title is required')).toBeVisible()
  await expect(page.getByText(/Item 1: category must be one of/)).toBeVisible()
})

test('a film gets its details from the title search', async ({ page }) => {
  await openTogether(page)
  await page.getByTestId('new-activity').click()
  const sheet = page.getByRole('dialog', { name: 'Add an idea' })
  await sheet.getByTestId('activity-title').fill('castle')
  await expect(sheet.getByRole('group', { name: 'Matches from TMDB' })).toHaveCount(0)
  await sheet.getByRole('button', { name: 'Film or show', exact: true }).click()
  await sheet.getByRole('button', { name: 'The Castle, Film · 1997' }).click()
  await expect(sheet.getByRole('button', { name: 'Remove the film details' })).toBeVisible()
  await expect(sheet.getByTestId('activity-title')).toHaveValue('The Castle')
  await page.getByTestId('save-activity').click()
  const card = page.getByRole('button', { name: 'The Castle', exact: true })
  await expect(card).toContainText('Film · 1997 · 1 h 25 min')
  await card.click()
  await expect(page.getByTestId('activity-media')).toContainText('A family fights to keep its home')
})

test('the film details can be removed from an idea', async ({ page }) => {
  await openTogether(page)
  await page.getByRole('button', { name: 'Watch The Dish' }).click()
  await expect(page.getByTestId('activity-media')).toBeVisible()
  await page.getByTestId('edit-activity').click()
  const sheet = page.getByRole('dialog', { name: 'Edit' })
  await sheet.getByRole('button', { name: 'Remove the film details' }).click()
  await expect(sheet.getByRole('button', { name: /^The Dish, Film/ })).toBeVisible()
  await page.getByTestId('save-activity').click()
  await expect(page.getByTestId('activity-media')).toHaveCount(0)
})
