import { expect, test, type Page } from '@playwright/test'

// A link from one area to a page in a different area must not trap the person there.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

async function openArea(page: Page, name: string) {
  const more = page.getByRole('tab', { name: 'More' })
  if (await more.isVisible()) await more.click()
  await page.getByRole('link', { name, exact: true }).filter({ visible: true }).click()
}

// The screens of the other areas stay in the page behind this one, so name the area.
const back = (page: Page, area: string) => page.getByRole('link', { name: `${area}, back` }).filter({ visible: true })

/** Add a bill to a vehicle, which opens the bill in Finance. */
async function addVehicleBill(page: Page) {
  await openArea(page, 'Vehicles')
  await page.getByRole('button', { name: 'Ute' }).first().click()
  await page.getByRole('button', { name: 'Add insurance' }).filter({ visible: true }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByTestId('cost-amount').fill('900')
  await sheet.getByTestId('cost-due').fill('2099-01-15')
  await sheet.getByTestId('save-cost').click()
  await expect(page).toHaveURL(/\/finance\/recurring\/\d+$/)
}

test('a new vehicle bill goes back to Finance', async ({ page }) => {
  await startDemo(page)
  await addVehicleBill(page)
  await back(page, 'Finance').click()
  await expect(page).toHaveURL(/\/finance(\?.*)?$/)
  await expect(back(page, 'Finance')).toHaveCount(0)
})

test('the navigation opens the main page of an area, not the last page', async ({ page }) => {
  await startDemo(page)
  await addVehicleBill(page)
  // The area that is open now, and then an area that was open before.
  await openArea(page, 'Finance')
  await expect(page).toHaveURL(/\/finance(\?.*)?$/)
  await expect(back(page, 'Finance')).toHaveCount(0)
  await openArea(page, 'Vehicles')
  await expect(page).toHaveURL(/\/vehicles$/)
  await expect(back(page, 'Vehicles')).toHaveCount(0)
  await openArea(page, 'Finance')
  await expect(page).toHaveURL(/\/finance(\?.*)?$/)
})

test('the address of a page opens it with a way back', async ({ page }) => {
  await startDemo(page)
  await page.goto('/finance/recurring/1')
  await expect(page.getByTestId('cost-yearly')).toBeVisible()
  await back(page, 'Finance').click()
  await expect(page).toHaveURL(/\/finance(\?.*)?$/)
})

test('a group in the side bar closes, and stays closed after a reload', async ({ page }) => {
  test.skip(test.info().project.name === 'phone', 'A phone has tiles on the More screen.')
  await startDemo(page)
  const nav = page.getByRole('navigation')
  await nav.getByRole('link', { name: 'Quotes', exact: true }).click()
  await nav.getByRole('button', { name: 'Jobs' }).click()
  // The area that is open now stays.
  await expect(nav.getByRole('link', { name: 'Quotes', exact: true })).toBeVisible()
  await expect(nav.getByRole('link', { name: 'Vendors', exact: true })).toHaveCount(0)
  await page.reload()
  await expect(nav.getByRole('button', { name: 'Jobs' })).toHaveAttribute('aria-expanded', 'false')
  await nav.getByRole('button', { name: 'Jobs' }).click()
  await expect(nav.getByRole('link', { name: 'Vendors', exact: true })).toBeVisible()
})
