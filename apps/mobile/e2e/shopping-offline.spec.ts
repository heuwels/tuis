import { expect, test, type Page } from '@playwright/test'

// The shopping lists with no server. The tests stand in for the server.

const HOME = 'http://tuis.test'
interface Item { id: number; listId: number; name: string; quantity: string | null; checked: boolean }

async function fakeServer(page: Page, origin: string) {
  const s = { online: true, posts: 0, items: [{ id: 1, listId: 1, name: 'bread', quantity: null, checked: false }, { id: 2, listId: 1, name: 'eggs', quantity: '12', checked: false }, { id: 3, listId: 2, name: 'screws', quantity: null, checked: false }] as Item[] }
  await page.route(`${HOME}/**`, async (route) => {
    if (!s.online) return route.abort()
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*, content-type', 'access-control-allow-methods': 'GET, POST, PUT, DELETE', 'access-control-allow-credentials': 'true' }
    const request = route.request()
    const method = request.method()
    const path = new URL(request.url()).pathname
    const json = (value: unknown, status = 200) => route.fulfill({ status, headers, json: value })
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    if (path === '/api/users') return json([{ id: 1, name: 'Sam', color: '#3b82f6' }])
    if (path === '/api/households') return json([{ id: 1, name: 'Home' }])
    const names = ['Groceries', 'Hardware']
    if (path === '/api/shopping/lists')
      return json(names.map((name, i) => {
        const items = s.items.filter((x) => x.listId === i + 1)
        return { id: i + 1, name, color: '#3b82f6', itemCount: items.length, checkedCount: items.filter((x) => x.checked).length }
      }))
    const list = /^\/api\/shopping\/lists\/(\d+)$/.exec(path)
    if (list) return json({ id: Number(list[1]), name: names[Number(list[1]) - 1], items: s.items.filter((x) => x.listId === Number(list[1])) })
    if (path === '/api/shopping/items' && method === 'POST') {
      s.posts++
      const { listId, name, quantity } = request.postDataJSON()
      s.items.push({ id: 50 + s.posts, listId, name, quantity, checked: false })
      return json({ success: true, id: 50 + s.posts }, 201)
    }
    const item = /^\/api\/shopping\/items\/(\d+)$/.exec(path)
    if (item) {
      const id = Number(item[1])
      if (method === 'DELETE') s.items = s.items.filter((x) => x.id !== id)
      else Object.assign(s.items.find((x) => x.id === id)!, request.postDataJSON())
      return json({ success: true })
    }
    return json({ error: 'Not found' }, 404)
  })
  await page.goto('/')
  await page.evaluate((server) => {
    localStorage.setItem('tuis:mode', 'server')
    localStorage.setItem('tuis:server', server)
    localStorage.setItem('tuis:user', '1')
  }, HOME)
  return s
}

const box = (page: Page, name: string) => page.getByRole('checkbox', { name })

test('the lists open, change and stay with no server, and go to the server later', async ({ page, baseURL }) => {
  const server = await fakeServer(page, baseURL!)
  await page.goto('/shopping')
  await expect(box(page, 'bread')).toBeVisible()
  // The app also keeps the list that the person did not open.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tuis:offline'))).toContain('screws')

  server.online = false
  await page.reload()
  await expect(page.getByText('Tuis can’t reach your server')).toBeVisible()
  await box(page, 'bread').click()
  await expect(box(page, 'bread')).toBeChecked()
  await page.getByTestId('add-item').fill('3 lemons')
  await page.getByTestId('add-item').press('Enter')
  await box(page, 'lemons').click()
  await expect(box(page, 'lemons')).toBeChecked()
  await page.getByRole('button', { name: 'Remove eggs' }).click()
  await expect(box(page, 'eggs')).toHaveCount(0)
  await expect(page.getByText(/^4 changes saved on this device/)).toBeVisible()
  await page.getByRole('button', { name: /^Hardware/ }).click()
  await expect(box(page, 'screws')).toBeVisible()
  await page.getByRole('button', { name: /^Groceries/ }).click()

  await page.reload()
  await expect(box(page, 'lemons')).toBeChecked()
  await expect(box(page, 'bread')).toBeChecked()
  await page.getByRole('button', { name: 'Send now' }).click()
  await expect(page.getByText('Tuis could not send the changes. They’re still on this device.')).toBeVisible()
  expect(server.items).toHaveLength(3)

  server.online = true
  await page.getByRole('button', { name: 'Send now' }).click()
  await expect(page.getByText('Tuis can’t reach your server')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tuis:shopping:queue'))).toBe('[]')
  expect(server.items.map((i) => [i.name, i.quantity, i.checked])).toEqual([['bread', null, true], ['screws', null, false], ['lemons', '3', true]])
  await expect(box(page, 'lemons')).toBeChecked()
})

test('the app opens on Home with no server, and Shopping is one tap away', async ({ page, baseURL }) => {
  const server = await fakeServer(page, baseURL!)
  await page.goto('/shopping')
  await expect(box(page, 'bread')).toBeVisible()
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tuis:offline'))).toContain('screws')
  server.online = false
  await page.goto('/')
  await page.getByRole('link', { name: 'Shopping' }).or(page.getByRole('tab', { name: 'Shopping' })).first().click()
  await expect(box(page, 'bread')).toBeVisible()
  await box(page, 'bread').click()
  await expect(page.getByText(/^1 change saved on this device/)).toBeVisible()
})
