import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/http'
import type { ShoppingItem } from '@/api/types'
import { mustStop } from '@/lib/offline/saved'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
})

type Queue = typeof import('@/lib/offline/changes')
let q: Queue
/** A new copy of the queue has its own ApiError class. */
let QueueError: typeof ApiError
/** The app closes and opens again: only the storage stays. */
const reopen = async () => {
  vi.resetModules()
  q = await import('@/lib/offline/changes')
  QueueError = (await import('@/api/http')).ApiError
}
beforeEach(async () => {
  store.clear()
  await reopen()
})

const HOME = 'https://home.test'
const to = { server: HOME, listId: 1 }
const item = (id: number, name: string, checked = false): ShoppingItem => ({ id, listId: 1, name, quantity: null, checked, sortOrder: 0, addedBy: null, createdAt: null })
const milk = { name: 'milk', quantity: '2', addedBy: 1 }
const kinds = () => q.getWaiting().changes.map((c) => c.kind)
const offline = () => new QueueError(0, 'No connection')

/** A server that keeps the items, and saves one item for each client ID, as the real one does. */
function server(items: ShoppingItem[] = [item(1, 'bread')]) {
  const s = {
    items,
    calls: [] as string[],
    ids: new Map<string, number>(),
    fail: null as null | ((call: string) => Error | null),
    /** The server does the work, but the answer does not arrive. */
    loseAnswer: false,
  }
  const call = async <T>(name: string, run: () => T): Promise<T> => {
    s.calls.push(name)
    const error = s.fail?.(name)
    if (error) throw error
    const result = run()
    if (s.loseAnswer) throw offline()
    return result
  }
  const find = (id: number) => {
    const found = s.items.find((i) => i.id === id)
    if (!found) throw new QueueError(404, 'Item not found')
    return found
  }
  const deps = {
    server: HOME,
    add: (b: { name: string; clientId?: string }) =>
      call(`add ${b.name}`, () => {
        const id = s.ids.get(b.clientId!) ?? 100 + s.ids.size
        if (!s.ids.has(b.clientId!)) s.items.push(item(id, b.name))
        s.ids.set(b.clientId!, id)
        return { id }
      }),
    update: (id: number, patch: object) => call(`edit ${id}`, () => Object.assign(find(id), patch)),
    remove: (id: number) => call(`remove ${id}`, () => void s.items.splice(s.items.indexOf(find(id)), 1)),
    beforeSaved: async () => {},
    saved: vi.fn(),
  }
  return { s, deps }
}

describe('the shopping queue', () => {
  it('keeps each of many fast taps, also after the app closes', async () => {
    await Promise.all([1, 2, 3, 4].map((id) => q.editItem(to, { id, name: `${id}` }, { checked: true })))
    await reopen()
    expect(q.getWaiting().changes.map((c) => c.itemId)).toEqual([1, 2, 3, 4])
  })

  it('joins the taps on one item, and drops an item that was added and removed', async () => {
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: true })
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: false, quantity: '2' })
    expect(q.getWaiting().changes).toMatchObject([{ kind: 'edit', patch: { checked: false, quantity: '2' } }])
    await q.addItem(to, milk)
    const id = q.getWaiting().changes[1].itemId
    await q.editItem(to, { id, name: 'milk' }, { checked: true })
    await q.removeItems(to, [{ id, name: 'milk' }])
    expect(kinds()).toEqual(['edit'])
    await q.removeItems(to, [{ id: 1, name: 'bread' }])
    expect(kinds()).toEqual(['remove'])
  })

  it('shows the changes on top of the list, and only on that list', async () => {
    await q.addItem(to, milk)
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: true })
    await q.removeItems(to, [{ id: 2, name: 'eggs' }])
    const shown = q.applyChanges([item(1, 'bread'), item(2, 'eggs')], 1, q.getWaiting().changes)
    expect(shown.map((i) => [i.name, i.checked])).toEqual([['bread', true], ['milk', false]])
    expect(q.applyChanges([item(1, 'bread')], 2, q.getWaiting().changes)).toEqual([item(1, 'bread')])
  })

  it('keeps the changes with no connection, and sends them in order later', async () => {
    const { s, deps } = server()
    s.fail = offline
    await q.addItem(to, milk)
    await q.editItem(to, { id: q.getWaiting().changes[0].itemId, name: 'milk' }, { checked: true })
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: true })
    expect(await q.sendChanges(deps)).toBe(0)
    expect(q.getWaiting().state).toBe('noServer')
    expect(s.calls).toEqual(['add milk'])

    await reopen()
    s.fail = null
    s.calls.length = 0
    expect(await q.sendChanges(deps)).toBe(3)
    // The tick goes to the ID that the server gave the new item.
    expect(s.calls).toEqual(['add milk', 'edit 100', 'edit 1'])
    expect(s.items.every((i) => i.checked)).toBe(true)
    expect(q.getWaiting()).toEqual({ changes: [], state: 'ok' })
  })

  it('does not add an item two times when the answer is lost', async () => {
    const { s, deps } = server()
    s.loseAnswer = true
    await q.addItem(to, milk)
    await q.sendChanges(deps)
    await reopen()
    s.loseAnswer = false
    // The server can have the item, so the app must ask it to remove the item.
    await q.removeItems(to, [{ id: q.getWaiting().changes[0].itemId, name: 'milk' }])
    expect(kinds()).toEqual(['add', 'remove'])
    await q.sendChanges(deps)
    expect(s.items.map((i) => i.name)).toEqual(['bread'])
  })

  it('keeps a change that comes during a send, also with the old ID of a new item', async () => {
    const { s, deps } = server()
    await q.addItem(to, milk)
    const { itemId } = q.getWaiting().changes[0]
    const add = deps.add
    deps.add = async (b) => {
      const result = await add(b)
      await q.editItem(to, { id: itemId, name: 'milk' }, { checked: true })
      return result
    }
    await q.sendChanges(deps)
    expect(s.items.find((i) => i.name === 'milk')?.checked).toBe(true)
    // An open screen can still have the old ID.
    await q.editItem(to, { id: itemId, name: 'milk' }, { quantity: '3' })
    expect(q.getWaiting().changes[0].itemId).toBe(100)
  })

  it('goes on when someone else removed the item', async () => {
    const { s, deps } = server()
    await q.editItem(to, { id: 9, name: 'gone' }, { checked: true })
    await q.removeItems(to, [{ id: 8, name: 'gone too' }])
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: true })
    await q.sendChanges(deps)
    expect(q.getWaiting().changes).toEqual([])
    expect(s.items[0].checked).toBe(true)
  })

  it('keeps a change that the server refuses, and sends the others', async () => {
    const { s, deps } = server()
    s.fail = (call) => (call === 'add milk' ? new QueueError(404, 'List not found') : null)
    await q.addItem(to, milk)
    const { itemId } = q.getWaiting().changes[0]
    await q.editItem(to, { id: itemId, name: 'milk' }, { checked: true })
    await q.editItem(to, { id: 1, name: 'bread' }, { checked: true })
    expect(await q.sendChanges(deps)).toBe(1)
    expect(q.getWaiting().changes).toMatchObject([{ kind: 'add', error: 'List not found' }, { kind: 'edit', itemId }])

    s.fail = null
    await q.retryRefused(HOME)
    expect(await q.sendChanges(deps)).toBe(2)
    expect(s.items.find((i) => i.name === 'milk')?.checked).toBe(true)
  })

  it('lets a person remove an item that the server refused', async () => {
    const { s, deps } = server()
    s.fail = () => new QueueError(404, 'List not found')
    await q.addItem(to, milk)
    await q.sendChanges(deps)
    await q.removeItems(to, [{ id: q.getWaiting().changes[0].itemId, name: 'milk' }])
    expect(q.getWaiting().changes).toEqual([])
  })

  it.each([
    [401, 'notAllowed'],
    [503, 'noServer'],
  ])('keeps all the changes after the status %i', async (status, state) => {
    const { s, deps } = server()
    s.fail = () => new QueueError(status, 'No')
    await q.addItem(to, milk)
    await q.sendChanges(deps)
    expect(q.getWaiting()).toMatchObject({ state, changes: [{ kind: 'add' }] })
    expect(q.getWaiting().changes[0].error).toBeUndefined()
  })

  it('sends only the changes for this server, until a person moves the others', async () => {
    const { s, deps } = server()
    await q.addItem({ server: 'http://10.0.0.2', listId: 1 }, milk)
    expect(await q.sendChanges(deps)).toBe(0)
    await q.moveChanges(q.getWaiting().changes, HOME)
    expect(await q.sendChanges(deps)).toBe(1)
    expect(s.items.map((i) => i.name)).toEqual(['bread', 'milk'])
  })
})

describe('the saved data', () => {
  const lists = ['shopping', 'lists']
  const list = (id: number) => ['shopping', 'list', id]

  it('comes back for the same server only, and as old data', async () => {
    vi.useFakeTimers()
    const { loadSaved, clearSaved } = await import('@/lib/offline/saved')
    const first = new QueryClient()
    loadSaved(first, HOME)
    first.setQueryData(['users'], [{ id: 1 }])
    first.setQueryData(['tasks', 1], [{ id: 1 }])
    first.setQueryData(lists, [{ id: 1 }])
    first.setQueryData(list(1), { id: 1, items: [item(1, 'bread')] })
    first.setQueryData(list(2), { id: 2, items: [] })
    vi.advanceTimersByTime(1000)

    const second = new QueryClient()
    loadSaved(second, HOME)
    expect(second.getQueryData(['users'])).toEqual([{ id: 1 }])
    expect(second.getQueryData(list(1))).toMatchObject({ items: [{ name: 'bread' }] })
    expect(second.getQueryState(lists)).toMatchObject({ status: 'success', dataUpdatedAt: 1 })
    // Not an area that works offline, and a list that someone deleted.
    expect(second.getQueryData(['tasks', 1])).toBeUndefined()
    expect(second.getQueryData(list(2))).toBeUndefined()

    const other = new QueryClient()
    loadSaved(other, 'https://other.test')
    expect(other.getQueryData(['users'])).toBeUndefined()

    clearSaved()
    vi.advanceTimersByTime(1000)
    expect(store.has('tuis:offline')).toBe(false)
    vi.useRealTimers()
  })
})

describe('mustStop', () => {
  it.each([
    [{ isError: false, data: undefined, error: null }, false],
    [{ isError: true, data: undefined, error: new ApiError(0, 'No connection') }, true],
    [{ isError: true, data: [1], error: new ApiError(0, 'No connection') }, false],
    [{ isError: true, data: [1], error: new ApiError(502, 'Bad gateway') }, false],
    [{ isError: true, data: [1], error: new ApiError(401, 'Pair again') }, true],
  ])('%j gives %s', (query, expected) => {
    expect(mustStop(query)).toBe(expected)
  })
})
