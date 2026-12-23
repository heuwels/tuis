import { expect, test } from '@playwright/test'

// Stats on the demo server: the mortgage, fuel and expense charts in one place.

test('stats show the mortgage, fuel and expense charts, and open their records', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
  await page.goto('/stats')
  await expect(page.getByRole('img', { name: /Equity over time/ }).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /split into interest and principal/ }).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /Fuel economy by month/ }).first()).toBeVisible()
  await expect(page.getByRole('img', { name: /Expenses each month/ })).toBeVisible()
  await expect(page.getByText('Done in the last 30 days')).toHaveCount(0)

  await page.getByRole('heading', { name: / fuel$/ }).first().scrollIntoViewIfNeeded()
  await page.getByRole('button', { name: 'Open expenses' }).click()
  await expect(page).toHaveURL(/\/finance\/expenses/)
})
