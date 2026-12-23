import { expect, test, type Page } from '@playwright/test'

// These tests use the demo server, so they need no Tuis server.

async function startDemo(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
}

test('the connect screen asks for a server address', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Connect to your server')).toBeVisible()
  await page.getByTestId('server-address').fill('127.0.0.1:1')
  await page.getByTestId('connect').click()
  await expect(page.getByRole('alert')).toContainText(/cannot connect|not a Tuis server/)
})

test('home shows the chores to do now and tonight’s meal', async ({ page }) => {
  await startDemo(page)
  await expect(page.getByText('Clean the shower')).toBeVisible()
  await expect(page.getByText('Spaghetti bolognese')).toBeVisible()
})

test('completing a chore moves it out of the late list', async ({ page }) => {
  await startDemo(page)
  await page.getByRole('button', { name: 'Mark Clean the shower as done' }).click()
  await expect(page.getByText('Clean the shower')).toHaveCount(0)
  await expect(page.getByText(/Done this week · \d+/)).toBeVisible()
})

test('a new chore shows on the chores screen', async ({ page }) => {
  await startDemo(page)
  await page.goto('/chores')
  await page.getByTestId('new-chore').click()
  const sheet = page.getByRole('dialog', { name: 'New chore' })
  await sheet.getByTestId('chore-name').fill('E2E Test Chore')
  await sheet.getByRole('button', { name: 'Garden', exact: true }).click()
  await sheet.getByRole('button', { name: 'Monthly', exact: true }).click()
  await page.getByTestId('save-chore').click()
  await expect(page.getByText('E2E Test Chore')).toBeVisible()
})

test('shopping items can be added and checked off', async ({ page }) => {
  await startDemo(page)
  await page.goto('/shopping')
  await page.getByTestId('add-item').fill('3 lemons')
  await page.getByTestId('add-item').press('Enter')
  await expect(page.getByText('lemons', { exact: true })).toBeVisible()
  await page.getByRole('checkbox', { name: 'lemons' }).click()
  await expect(page.getByRole('checkbox', { name: 'lemons' })).toBeChecked()
})

test('a shopping item can be edited', async ({ page }) => {
  await startDemo(page)
  await page.goto('/shopping')
  await page.getByTestId('add-item').fill('3 lemons')
  await page.getByTestId('add-item').press('Enter')
  await page.getByRole('button', { name: 'Edit lemons' }).click()
  const sheet = page.getByRole('dialog', { name: 'Edit item' })
  await expect(sheet.getByTestId('item-quantity')).toHaveValue('3')
  await sheet.getByTestId('item-name').fill('limes')
  await sheet.getByTestId('item-quantity').fill('6')
  await page.getByTestId('save-item').click()
  await expect(sheet).toHaveCount(0)
  await expect(page.getByRole('checkbox', { name: 'limes' })).toBeVisible()
  await page.getByRole('button', { name: 'Edit limes' }).click()
  await expect(sheet.getByTestId('item-quantity')).toHaveValue('6')
  await expect(page.getByRole('checkbox', { name: 'lemons' })).toHaveCount(0)
})

test('the item field keeps the focus, so items can be added one after another', async ({ page }) => {
  await startDemo(page)
  await page.goto('/shopping')
  const input = page.getByTestId('add-item')
  await input.fill('limes')
  await input.press('Enter')
  await expect(page.getByText('limes', { exact: true })).toBeVisible()
  // The web TextInput blurs after a submit unless it is told not to.
  await page.waitForTimeout(300)
  await expect(input).toBeFocused()
  await page.keyboard.type('basil')
  await page.keyboard.press('Enter')
  await expect(page.getByText('basil', { exact: true })).toBeVisible()
})

test('a recipe scales and opens in cook mode', async ({ page }) => {
  await startDemo(page)
  await page.goto('/recipes')
  await page.getByRole('button', { name: 'Spaghetti bolognese' }).first().click()
  await page.getByRole('button', { name: '2×' }).click()
  await expect(page.getByText('1kg')).toBeVisible()
  await page.getByTestId('cook').click()
  await page.getByTestId('cook-next').click()
  await expect(page.getByText('STEP 1 OF 4')).toBeVisible()
})

test('the meal week can plan a meal without a recipe', async ({ page }) => {
  await startDemo(page)
  await page.goto('/meals')
  await page.getByRole('button', { name: /Add a meal on/ }).first().click()
  await page.getByLabel('Meal name').fill('E2E Test Pizza')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText('E2E Test Pizza')).toBeVisible()
})
