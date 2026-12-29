import { expect, test, type Page } from '@playwright/test'

// Recurring costs against the demo server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

test('home shows the renewal that is near, and its page shows the price rise', async ({ page }) => {
  await startDemo(page)
  await page.getByRole('button', { name: 'Home insurance' }).first().click()
  await expect(page).toHaveURL(/\/finance\/recurring\/\d+/)
  await expect(page.getByTestId('loyalty-tip')).toContainText('went up 20% last time')
  await expect(page.getByRole('img', { name: /^Price from \$1,640\.00/ })).toBeVisible()
})

test('a switch of insurer records the new price and moves the due date', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/recurring/1')
  const before = await page.getByTestId('cost-next').textContent()
  await page.getByTestId('record-price').click()
  const sheet = page.getByRole('dialog', { name: 'Record a renewal' })
  await sheet.getByTestId('price-amount').fill('1650')
  await sheet.getByRole('button', { name: 'Switched' }).click()
  await sheet.getByTestId('price-provider').fill('Better Mutual')
  await sheet.getByTestId('save-price').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('cost-yearly')).toContainText('$1,650')
  await expect(page.getByTestId('cost-next')).not.toHaveText(before!)
  await expect(page.getByText(/Better Mutual · Switched/)).toBeVisible()
  await expect(page.getByTestId('loyalty-tip')).toHaveCount(0)
})

test('a new subscription counts in the totals, and stops counting when it is cancelled', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/recurring')
  const yearly = page.getByTestId('recurring-yearly')
  const before = await yearly.textContent()
  await page.getByTestId('add-cost').click()
  const sheet = page.getByRole('dialog', { name: 'Add a recurring cost' })
  await sheet.getByTestId('save-cost').click()
  await expect(sheet.getByText('Type a name.')).toBeVisible()
  await sheet.getByTestId('cost-name').fill('E2E streaming')
  await sheet.getByTestId('cost-amount').fill('100')
  await sheet.getByTestId('cost-due').fill('2099-01-15')
  await sheet.getByTestId('save-cost').click()
  await expect(page.getByRole('heading', { name: 'E2E streaming' })).toBeVisible()
  await expect(page.getByTestId('cost-yearly')).toContainText('$1,200')
  await page.getByTestId('end-cost').click()
  await expect(page.getByText('Start it again')).toBeVisible()
  await page.goto('/finance/recurring')
  await expect(yearly).toHaveText(before!)
})

test('a vehicle shows its costs, and its insurance date comes from them', async ({ page }) => {
  await startDemo(page)
  await page.goto('/vehicles/1')
  await expect(page.getByText(/a year, on top of fuel and services/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Family car insurance' })).toBeVisible()
  // The list of vehicles is behind this page, and it shows a different vehicle.
  await expect(page.getByTestId('add-rego-cost').filter({ visible: true })).toHaveCount(0)
})
