import { expect, test } from '@playwright/test'

// Stats on the demo server.

test('stats show the totals and the charts', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
  await page.goto('/stats')
  await expect(page.getByText('Done in the last 30 days')).toBeVisible()
  await expect(page.getByText('Done this month', { exact: true })).toBeVisible()
  await expect(page.getByRole('img', { name: /Chores done each day/ })).toBeVisible()
  await page.getByRole('button', { name: 'Running total' }).click()
  await expect(page.getByRole('img', { name: /Running total of chores done/ })).toBeVisible()
  await expect(page.getByText('Done this week by person')).toBeVisible()
})
