import { expect, test, type Page } from '@playwright/test'

// These tests use the demo server, so they need no Tuis server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

async function openFamilyCar(page: Page) {
  await page.goto('/vehicles')
  await page.getByRole('button', { name: 'Family car' }).first().click()
  await expect(page.getByRole('heading', { name: 'Family car' })).toBeVisible()
}

test('the vehicle screen shows the summary, costs and fuel log', async ({ page }) => {
  await startDemo(page)
  await openFamilyCar(page)
  await expect(page.getByText('Toyota RAV4 Hybrid 2021').last()).toBeVisible()
  await expect(page.getByText('Running cost')).toBeVisible()
  await expect(page.getByRole('img', { name: /Fuel economy by month/ })).toBeVisible()
  await expect(page.getByText('50,000 km service')).toBeVisible()
})

test('a new fuel entry shows in the fuel log', async ({ page }) => {
  await startDemo(page)
  await openFamilyCar(page)
  await page.getByTestId('add-fuel').click()
  const sheet = page.getByRole('dialog', { name: 'Add fuel' })
  await sheet.getByTestId('fuel-litres').fill('40')
  await sheet.getByTestId('fuel-cost').fill('120')
  await expect(sheet.getByText('Price $3.000/L')).toBeVisible()
  await sheet.getByTestId('fuel-odometer').fill('999999')
  await page.getByTestId('save-fuel').click()
  await expect(page.getByRole('dialog', { name: 'Add fuel' })).toHaveCount(0)
  await expect(page.getByText('$120.00').first()).toBeVisible()
})

test('the fuel form asks for the missing numbers', async ({ page }) => {
  await startDemo(page)
  await openFamilyCar(page)
  await page.getByTestId('add-fuel').click()
  await page.getByTestId('save-fuel').click()
  await expect(page.getByText('Type the litres.')).toBeVisible()
  await expect(page.getByText('Type the odometer in whole km.')).toBeVisible()
})

test('a new service shows in the services list', async ({ page }) => {
  await startDemo(page)
  await openFamilyCar(page)
  await page.getByTestId('add-service').click()
  const sheet = page.getByRole('dialog', { name: 'Add service' })
  await sheet.getByTestId('service-description').fill('E2E new battery')
  await sheet.getByRole('button', { name: 'Battery', exact: true }).click()
  await sheet.getByTestId('service-cost').fill('210')
  await page.getByTestId('save-service').click()
  await expect(page.getByText('E2E new battery')).toBeVisible()
})

test('a new vehicle shows in the list', async ({ page }) => {
  await startDemo(page)
  await page.goto('/vehicles')
  await page.getByTestId('new-vehicle').click()
  const sheet = page.getByRole('dialog', { name: 'New vehicle' })
  await sheet.getByTestId('vehicle-name').fill('E2E Runabout')
  await page.getByTestId('save-vehicle').click()
  await expect(page.getByRole('heading', { name: 'E2E Runabout' })).toBeVisible()
})
