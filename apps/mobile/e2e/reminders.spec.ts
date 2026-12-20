import { expect, test, type Page } from '@playwright/test'

// The prep steps of a recipe, and the Reminders and Calendar feed sections of
// Settings, against the demo server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

test('a recipe shows its prep steps, and a new step saves', async ({ page }) => {
  await startDemo(page)
  await page.goto('/recipes')
  await page.getByRole('button', { name: 'Spaghetti bolognese' }).first().click()
  const prep = page.getByTestId('recipe-prep-reminders')
  await expect(prep.getByText('Take the mince out of the freezer')).toBeVisible()
  await expect(prep.getByText('The day before at 18:00')).toBeVisible()

  await page.getByRole('button', { name: 'Edit' }).click()
  const sheet = page.getByRole('dialog', { name: 'Edit recipe' })
  await sheet.getByTestId('add-prep-step').click()
  await sheet.getByTestId('prep-step-1').fill('Grate the parmesan')
  await sheet.getByTestId('prep-time-1').fill('6pm')
  await page.getByTestId('save-recipe').click()
  await expect(sheet.getByText('Type the time of prep step 2 as HH:MM, for example 18:00.')).toBeVisible()

  await sheet.getByTestId('prep-time-1').fill('1730')
  await sheet.getByRole('button', { name: 'On the day' }).nth(1).click()
  await page.getByTestId('save-recipe').click()
  await expect(sheet).toBeHidden()
  await expect(prep.getByText('Grate the parmesan')).toBeVisible()
  await expect(prep.getByText('On the day at 17:30')).toBeVisible()
  await expect(prep.getByText('Take the mince out of the freezer')).toBeVisible()
})

test('settings explain reminders and the calendar feed in the web demo', async ({ page }) => {
  await startDemo(page)
  await page.goto('/settings')
  await page.getByTestId('settings-reminders').click()
  await expect(page.getByText('Use the app on your phone')).toBeVisible()

  if (!(await page.getByTestId('settings-feed').isVisible())) await page.goBack()
  await page.getByTestId('settings-feed').click()
  await expect(page.getByText('The demo has no calendar feed. Connect to your Tuis server to use it.')).toBeVisible()
})
