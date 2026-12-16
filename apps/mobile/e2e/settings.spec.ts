import { expect, test, type Page } from '@playwright/test'

// Settings against the demo server. On a phone each section opens as its own
// screen. On a desktop the section shows next to the list. The same clicks
// work on both.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

// The demo keeps its data in memory and a page load starts it again. So load
// /settings only the first time, and go back in the app after that.
async function openSection(page: Page, key: string) {
  const link = page.getByTestId(`settings-${key}`)
  if (!page.url().includes('/settings')) await page.goto('/settings')
  else if (!(await link.isVisible())) await page.goBack()
  await link.click()
}

test('a new person shows in the list and in the household', async ({ page }) => {
  await startDemo(page)
  await openSection(page, 'people')
  await page.getByTestId('add-person').click()
  const sheet = page.getByRole('dialog', { name: 'Add a person' })
  await sheet.getByTestId('person-name').fill('Jordan')
  await sheet.getByRole('radio', { name: 'Green' }).click()
  await page.getByTestId('save-person').click()
  await expect(page.getByRole('button', { name: 'Edit Jordan' })).toBeVisible()

  await openSection(page, 'households')
  await expect(page.getByRole('button', { name: 'Remove Jordan from Our home' })).toBeVisible()
})

test('a person can be renamed', async ({ page }) => {
  await startDemo(page)
  await openSection(page, 'people')
  await page.getByRole('button', { name: 'Edit Alex' }).click()
  const sheet = page.getByRole('dialog', { name: 'Edit Alex' })
  await sheet.getByTestId('person-name').fill('Alexis')
  await page.getByTestId('save-person').click()
  await expect(page.getByRole('button', { name: 'Edit Alexis' })).toBeVisible()
})

test('a new household becomes the current household', async ({ page }) => {
  await startDemo(page)
  await openSection(page, 'households')
  await page.getByTestId('new-household').click()
  await page.getByTestId('household-name').fill('E2E Cabin')
  await page.getByTestId('save-household').click()
  await expect(page.getByRole('heading', { name: 'E2E Cabin' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Switch to this household' })).toBeVisible()
})

test('the browser-only sections explain what to do in the demo', async ({ page }) => {
  await startDemo(page)
  for (const key of ['pair', 'tokens', 'calendar']) {
    await openSection(page, key)
    await expect(page.getByText('Open Tuis in a browser').first()).toBeVisible()
  }
})

test('the theme can be dark', async ({ page }) => {
  await startDemo(page)
  await openSection(page, 'appearance')
  await page.getByRole('radio', { name: 'Dark' }).click()
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
  await openSection(page, 'appearance')
  await expect(page.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
})

test('the demo can start again from the server section', async ({ page }) => {
  await startDemo(page)
  await openSection(page, 'about')
  await page.getByTestId('reset-demo').click()
  await expect(page.getByRole('button', { name: 'Sam' })).toBeVisible()
})
