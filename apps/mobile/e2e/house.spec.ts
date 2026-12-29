import { expect, test, type Page } from '@playwright/test'

// Appliances, vendors and quotes against the demo server. They work on the
// phone layout (a detail screen) and on the desktop layout (a split view).

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

test('an appliance shows its warranty, manual and service history', async ({ page }) => {
  await startDemo(page)
  await page.goto('/appliances')
  await expect(page.getByText('Warranty ends soon').first()).toBeVisible()
  await page.getByRole('button', { name: 'Lawn mower', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Lawn mower' })).toBeVisible()
  await expect(page.getByText('Mow the lawn').first()).toBeVisible()
  await expect(page.getByText('$60').first()).toBeVisible()
})

test('a new appliance shows in the list', async ({ page }) => {
  await startDemo(page)
  await page.goto('/appliances')
  await page.getByTestId('new-appliance').click()
  const sheet = page.getByRole('dialog', { name: 'New appliance' })
  await sheet.getByTestId('appliance-name').fill('E2E Freezer')
  await sheet.getByRole('button', { name: 'Garage', exact: true }).click()
  await sheet.getByRole('button', { name: '2 years', exact: true }).click()
  await page.getByTestId('save-appliance').click()
  await expect(page.getByRole('heading', { name: 'E2E Freezer' })).toBeVisible()
  await expect(page.getByText('Under warranty').filter({ visible: true }).first()).toBeVisible()
})

test('a vendor has call, email and website actions', async ({ page }) => {
  await startDemo(page)
  await page.goto('/vendors')
  await page.getByRole('button', { name: 'Harbour Plumbing', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Harbour Plumbing' })).toBeVisible()
  await expect(page.getByTestId('call-vendor')).toBeVisible()
  await expect(page.getByTestId('email-vendor')).toBeVisible()
  await expect(page.getByTestId('website-vendor')).toBeVisible()
  await expect(page.getByText('Replace the hot water system').first()).toBeVisible()
})

test('a new vendor shows in the list', async ({ page }) => {
  await startDemo(page)
  await page.goto('/vendors')
  await page.getByTestId('new-vendor').click()
  const sheet = page.getByRole('dialog', { name: 'New vendor' })
  await sheet.getByTestId('vendor-name').fill('E2E Roofing')
  await sheet.getByTestId('vendor-phone').fill('0400 123 456')
  await sheet.getByRole('radio', { name: '4 stars' }).click()
  await page.getByTestId('save-vendor').click()
  await expect(page.getByRole('heading', { name: 'E2E Roofing' })).toBeVisible()
  await expect(page.getByTestId('call-vendor')).toBeVisible()
})

test('quotes show the budget, and a pending quote can be accepted', async ({ page }) => {
  await startDemo(page)
  await page.goto('/quotes')
  await expect(page.getByTestId('budget-remaining')).toHaveText('$4,420')
  await expect(page.getByTestId('budget-after-pending')).toHaveText('-$70')
  await page.getByRole('button', { name: /^Two power points in the garage/ }).click()
  await page.getByTestId('accept-quote').click()
  await expect(page.getByTestId('accept-quote')).toHaveCount(0)
  // A reload starts the demo again, so go back in the app instead.
  if (test.info().project.name === 'phone') await page.goBack()
  await expect(page.getByText('Accepted · 2').first()).toBeVisible()
  await expect(page.getByTestId('budget-after-pending')).toHaveText('$570')
})

test('a new quote adds to the pending total', async ({ page }) => {
  await startDemo(page)
  await page.goto('/quotes')
  await page.getByTestId('new-quote').click()
  const sheet = page.getByRole('dialog', { name: 'New quote' })
  await sheet.getByTestId('quote-description').fill('E2E Fence repair')
  await sheet.getByTestId('quote-total').fill('500')
  await page.getByTestId('save-quote').click()
  await expect(page.getByRole('heading', { name: 'E2E Fence repair' })).toBeVisible()
  await expect(page.getByTestId('quote-total-amount')).toHaveText('$500')
})

test('a document can be added to an appliance, opened and deleted', async ({ page }) => {
  await startDemo(page)
  await page.goto('/appliances')
  await page.getByRole('button', { name: 'Lawn mower', exact: true }).click()
  await expect(page.getByText('No documents yet.', { exact: false })).toBeVisible()
  await page.getByTestId('add-file').click()
  const sheet = page.getByRole('dialog', { name: 'Add a document' })
  await sheet.getByRole('button', { name: 'Receipt', exact: true }).click()
  const chooser = page.waitForEvent('filechooser')
  await sheet.getByTestId('choose-file').click()
  await (await chooser).setFiles({ name: 'Mower receipt.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
  const row = page.getByRole('link', { name: 'Open Mower receipt.pdf' })
  await expect(row).toBeVisible()
  await expect(row).toContainText('Receipt · 1 KB')
  const popup = page.waitForEvent('popup')
  await row.click()
  await popup
  page.on('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Delete Mower receipt.pdf' }).click()
  const ok = page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true })
  if (await ok.isVisible().catch(() => false)) await ok.click()
  await expect(row).toHaveCount(0)
})

test('the form shows no link fields for a new appliance', async ({ page }) => {
  await startDemo(page)
  await page.goto('/appliances')
  await page.getByTestId('new-appliance').click()
  const sheet = page.getByRole('dialog', { name: 'New appliance' })
  await expect(sheet.getByTestId('appliance-name')).toBeVisible()
  await expect(sheet.getByLabel('Manual link')).toHaveCount(0)
})
