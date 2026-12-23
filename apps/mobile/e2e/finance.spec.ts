import { expect, test, type Page } from '@playwright/test'

// Finance against the demo server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

test('the overview shows each part of finance and opens it', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance')
  await expect(page.getByTestId('finance-recurring')).toHaveText(/\$[\d,]+ a month/)
  await expect(page.getByTestId('finance-expenses')).toContainText('$')
  await expect(page.getByTestId('finance-property')).toHaveText(/\$[\d,]+ equity/)
  await page.getByRole('button', { name: 'Property', exact: true }).click()
  await expect(page).toHaveURL(/\/finance\/property$/)
  await expect(page.getByTestId('net-equity')).toContainText('$')
  await expect(page.getByText('14 Wattle Street, Brunswick VIC')).toBeVisible()
  await expect(page.getByText('3/18 Ocean Parade, Coogee NSW')).toBeVisible()
})

test('a property shows its equity, chart and records', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/property')
  await page.getByRole('button', { name: /14 Wattle Street/ }).click()
  await expect(page.getByTestId('metric-value')).toContainText('$935,000')
  await expect(page.getByText('Equity over time')).toBeVisible()
  await expect(page.getByText('Mortgage payments')).toBeVisible()
})

test('a property shows the home value, the loan to value and the payments, and a tap shows the figures', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/property')
  await page.getByRole('button', { name: /14 Wattle Street/ }).click()
  await expect(page.getByText('Home value', { exact: true })).toBeVisible()
  await expect(page.getByText('Loan to value', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('Payments', { exact: true })).toBeVisible()
  const payments = page.getByRole('img', { name: /^Payments from/ })
  const caption = page.getByTestId('chart-detail').last()
  await expect(caption).toContainText(/paid \$[\d,]+\.\d\d, interest \$[\d,]+\.\d\d, principal \$[\d,]+\.\d\d/)
  const before = await caption.textContent()
  await payments.click({ position: { x: 40, y: 100 } })
  await expect(caption).not.toHaveText(before!)
})

test('a new valuation changes the current value', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/property/1')
  await page.getByTestId('add-valuation').click()
  const sheet = page.getByRole('dialog', { name: 'Add a valuation' })
  await sheet.getByTestId('valuation-value').fill('990000')
  await page.getByTestId('save-valuation').click()
  await expect(page.getByTestId('metric-value')).toContainText('$990,000')
})

test('an expense can be added, filtered and deleted', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/expenses')
  await page.getByTestId('add-expense').click()
  const sheet = page.getByRole('dialog', { name: 'Add an expense' })
  await sheet.getByTestId('expense-description').fill('E2E pool pump')
  await sheet.getByTestId('expense-amount').fill('640')
  await sheet.getByTestId('expense-category').fill('Pool')
  await page.getByTestId('save-expense').click()
  await expect(page.getByText('E2E pool pump').first()).toBeVisible()

  await page.getByRole('button', { name: 'Pool', exact: true }).first().click()
  await expect(page.getByTestId('expenses-total')).toHaveText('Total $640.00')

  page.on('dialog', (d) => d.accept())
  await page.getByRole('button', { name: /E2E pool pump/ }).first().click()
  await page.getByRole('dialog', { name: 'Edit expense' }).getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByText('E2E pool pump')).toHaveCount(0)
})
