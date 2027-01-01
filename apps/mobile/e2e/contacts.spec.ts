import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

// The address book against the demo server, on the phone and the desktop layout.

async function openContacts(page: Page) {
  await page.goto('/')
  await page.getByTestId('demo').click()
  await page.getByRole('button', { name: 'Sam' }).click()
  await expect(page.getByText(/Good (morning|afternoon|evening), Sam/)).toBeVisible()
  await page.goto('/contacts')
}

async function exported(page: Page, button: string) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId(button).click()])
  return { name: download.suggestedFilename(), text: readFileSync(await download.path(), 'utf8') }
}

test('a contact shows its details, and a new contact can be changed and deleted', async ({ page }) => {
  await openContacts(page)
  await page.getByRole('button', { name: 'Nina Patel', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Nina Patel' })).toBeVisible()
  await expect(page.getByTestId('call-contact-0')).toBeVisible()
  await expect(page.getByText('12 March')).toBeVisible()
  if (test.info().project.name === 'phone') await page.goBack()

  await page.getByTestId('new-contact').click()
  const sheet = page.getByRole('dialog', { name: 'New contact' })
  await sheet.getByTestId('save-contact').click()
  await expect(sheet.getByRole('alert')).toHaveText('Type a name or an organisation.')
  await sheet.getByTestId('contact-firstName').fill('Ada')
  await sheet.getByTestId('contact-lastName').fill('Testing')
  await sheet.getByRole('button', { name: 'Friends', exact: true }).click()
  await sheet.getByTestId('contact-phone-0').fill('0400 123 456')
  await sheet.getByTestId('add-contact-phone').click()
  await sheet.getByTestId('contact-phone-1').fill('03 5550 0000')
  await sheet.getByTestId('contact-birthday-day').fill('29')
  await sheet.getByTestId('contact-birthday-month').fill('2')
  await sheet.getByTestId('save-contact').click()
  await expect(page.getByRole('heading', { name: 'Ada Testing' })).toBeVisible()
  await expect(page.getByTestId('call-contact-1')).toBeVisible()
  await expect(page.getByText('29 February')).toBeVisible()

  await page.getByTestId('edit-contact').click()
  await page.getByTestId('contact-notes').fill('Met at the park')
  await page.getByTestId('save-contact').click()
  await expect(page.getByText('Met at the park')).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByTestId('delete-contact').click()
  await expect(page.getByRole('button', { name: 'Ada Testing', exact: true })).toHaveCount(0)
})

test('the contacts export to iOS and to Android', async ({ page }) => {
  await openContacts(page)
  await page.getByTestId('export-contacts').click()
  const sheet = page.getByRole('dialog', { name: 'Export contacts' })
  await expect(sheet.getByTestId('export-count')).toHaveText('6 contacts')
  const all = await exported(page, 'export-ios')
  expect(all.name).toBe('Tuis contacts.vcf')
  expect(all.text.match(/BEGIN:VCARD/g)).toHaveLength(6)
  await expect(sheet.getByRole('status')).toContainText('iPhone')

  await sheet.getByRole('button', { name: 'Family', exact: true }).click()
  await expect(sheet.getByTestId('export-count')).toHaveText('2 contacts')
  const family = await exported(page, 'export-android')
  expect(family.text.match(/BEGIN:VCARD/g)).toHaveLength(2)
  await sheet.getByRole('button', { name: 'Close' }).last().click()

  await page.getByRole('button', { name: 'Nina Patel', exact: true }).click()
  await page.getByTestId('export-contact').click()
  const nina = await exported(page, 'export-android')
  expect(nina.name).toBe('Nina Patel.vcf')
  expect(nina.text).toContain('BDAY:--03-12')
})
