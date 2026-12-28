// The changes to shopping items that wait for the server. A change goes in
// this queue first, so a tap works at once with no connection. The queue
// sends the changes in order. The screens show the data of the server with
// the changes of the queue on top.
import { ApiError } from '@/api/http'
import type { CreateShoppingItemRequest, ShoppingItem, UpdateShoppingItemRequest } from '@/api/types'
import { getItem, saveItem } from '@/lib/storage'

interface Base {
  id: string
  /** The server that the change is for. */
  server: string
  listId: number
  /** An item that the server does not have yet has a negative ID. */
  itemId: number
  /** The name of the item, for messages. */
  name: string
  /** The app started to send this change, so the server can have it. */
  tried?: boolean
  /** The answer of the server, when it refused the change. */
  error?: string
}
export type ItemPatch = Pick<UpdateShoppingItemRequest, 'checked' | 'name' | 'quantity'>
export type Change = Base & ({ kind: 'add'; quantity: string | null; addedBy: number | null } | { kind: 'edit'; patch: ItemPatch } | { kind: 'remove' })

/** What the last attempt to send found. */
export type SendState = 'ok' | 'noServer' | 'notAllowed'

export interface Waiting {
  changes: Change[]
  state: SendState
}

const KEY = 'tuis:shopping:queue'

// Memory has the queue, and the device has a copy. Many taps can come before
// the device wrote the first one.
let waiting: Waiting | null = null
let writing: Promise<void> = Promise.resolve()
const listeners = new Set<() => void>()
/** The ID on the server of each item that this app added since it opened. */
const realIds = new Map<number, number>()
let lastId = 0

export function getWaiting(): Waiting {
  if (!waiting) {
    let changes: Change[] = []
    try {
      const value: unknown = JSON.parse(getItem(KEY) ?? '[]')
      if (Array.isArray(value)) changes = value as Change[]
    } catch {
      // Start with an empty queue.
    }
    waiting = { changes, state: 'ok' }
  }
  return waiting
}

export function subscribeWaiting(listener: () => void): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function set(next: Partial<Waiting>): Promise<void> {
  const before = getWaiting()
  waiting = { ...before, ...next }
  if (waiting.changes !== before.changes) {
    const text = JSON.stringify(waiting.changes)
    writing = writing.catch(() => {}).then(() => saveItem(KEY, text))
  }
  listeners.forEach((l) => l())
  return writing
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
const realId = (id: number) => realIds.get(id) ?? id

export interface Target {
  server: string
  listId: number
}

/** Each of these functions rejects if the device cannot save the change. */
export function addItem(to: Target, item: { name: string; quantity: string | null; addedBy: number | null }): Promise<void> {
  // The time makes the ID different from the IDs of an earlier session.
  lastId = Math.min(-Date.now(), lastId - 1)
  return set({ changes: [...getWaiting().changes, { ...to, ...item, kind: 'add', id: newId(), itemId: lastId }] })
}

export function editItem(to: Target, item: { id: number; name: string }, patch: ItemPatch): Promise<void> {
  const itemId = realId(item.id)
  const { changes } = getWaiting()
  const same = changes.findLast((ch) => ch.server === to.server && ch.itemId === itemId)
  // Two taps on the same item need one request. The server can already have a
  // change that the app tried to send, so that one must stay as it is.
  if (same?.kind === 'edit' && !same.tried) {
    return set({ changes: changes.map((ch) => (ch === same ? { ...same, patch: { ...same.patch, ...patch } } : ch)) })
  }
  return set({ changes: [...changes, { ...to, kind: 'edit', id: newId(), itemId, name: item.name, patch }] })
}

export function removeItems(to: Target, items: { id: number; name: string }[]): Promise<void> {
  let { changes } = getWaiting()
  for (const item of items) {
    const itemId = realId(item.id)
    const isItem = (ch: Change) => ch.server === to.server && ch.itemId === itemId
    const onlyHere = changes.some((ch) => isItem(ch) && ch.kind === 'add' && (!ch.tried || !!ch.error))
    changes = changes.filter((ch) => !isItem(ch) || (ch.tried && !onlyHere))
    if (!onlyHere) changes.push({ ...to, kind: 'remove', id: newId(), itemId, name: item.name })
  }
  return set({ changes })
}

/** Delete changes that the person does not want to send. An item that was not added takes its other changes with it. */
export function discardChanges(gone: Change[]): Promise<void> {
  const added = new Set(gone.filter((ch) => ch.kind === 'add').map((ch) => ch.itemId))
  const ids = new Set(gone.map((ch) => ch.id))
  return set({ changes: getWaiting().changes.filter((ch) => !ids.has(ch.id) && !added.has(ch.itemId)) })
}

/** Try the changes that the server refused again. */
export function retryRefused(server: string): Promise<void> {
  return set({ changes: getWaiting().changes.map((ch) => (ch.server === server && ch.error ? { ...ch, error: undefined } : ch)) })
}

/** Send the changes for an old address to a different address of the same server. */
export function moveChanges(from: Change[], server: string): Promise<void> {
  const ids = new Set(from.map((ch) => ch.id))
  return set({ changes: getWaiting().changes.map((ch) => (ids.has(ch.id) ? { ...ch, server, error: undefined } : ch)) })
}

/** The items of a list after these changes. */
export function applyChanges(items: ShoppingItem[], listId: number, changes: Change[]): ShoppingItem[] {
  let result = items
  for (const ch of changes) {
    if (ch.listId !== listId) continue
    if (ch.kind === 'add') {
      result = [...result, { id: ch.itemId, listId, name: ch.name, quantity: ch.quantity, checked: false, sortOrder: 0, addedBy: ch.addedBy, createdAt: null }]
    } else if (ch.kind === 'edit') {
      result = result.map((i) => (i.id === ch.itemId ? { ...i, ...ch.patch } : i))
    } else {
      result = result.filter((i) => i.id !== ch.itemId)
    }
  }
  return result
}

export interface SendDeps {
  server: string
  add: (body: CreateShoppingItemRequest) => Promise<{ id: number }>
  update: (id: number, patch: ItemPatch) => Promise<unknown>
  remove: (id: number) => Promise<unknown>
  /** Called before `saved`, to stop a request that can bring back the old data. */
  beforeSaved: (listId: number) => Promise<void>
  /** The server has the change. It must put the change in the data of the app at once. */
  saved: (change: Change) => void
}

let running: Promise<number> | null = null

/** Send the changes for this server, in order. It returns the number of changes that the server saved. */
export function sendChanges(deps: SendDeps): Promise<number> {
  running ??= send(deps).finally(() => {
    running = null
  })
  return running
}

/** The server, or a proxy in front of it, cannot answer now. The change is not the problem. */
const isBusy = (status: number) => [0, 408, 429, 502, 503, 504].includes(status)

async function send(deps: SendDeps): Promise<number> {
  let sent = 0
  const drop = (id: string) => getWaiting().changes.filter((ch) => ch.id !== id)
  for (;;) {
    // Read the queue each time: a new change can come in during a send.
    const { changes } = getWaiting()
    // A change to an item that the server refused must wait for that item.
    const refused = new Set(changes.filter((ch) => ch.kind === 'add' && ch.error).map((ch) => ch.itemId))
    const change = changes.find((ch) => ch.server === deps.server && !ch.error && !refused.has(ch.itemId))
    if (!change) {
      if (getWaiting().state !== 'ok') void set({ state: 'ok' }).catch(() => {})
      return sent
    }
    if (!change.tried) {
      // The device must know this before the server can have the item.
      await set({ changes: changes.map((ch) => (ch.id === change.id ? { ...ch, tried: true } : ch)) }).catch(() => {})
    }
    let itemId = change.itemId
    try {
      if (change.kind === 'add') {
        const { listId, name, quantity, addedBy, id } = change
        itemId = (await deps.add({ listId, name, quantity, addedBy, clientId: id })).id
      } else if (change.kind === 'edit') await deps.update(itemId, change.patch)
      else await deps.remove(itemId)
    } catch (e) {
      const status = e instanceof ApiError ? e.status : -1
      if (isBusy(status) || status === 401 || status === 403) {
        void set({ state: isBusy(status) ? 'noServer' : 'notAllowed' }).catch(() => {})
        return sent
      }
      // Someone else removed the item, so there is nothing left to change.
      const gone = status === 404 && change.kind !== 'add'
      if (!gone) {
        const error = e instanceof Error ? e.message : 'The server did not accept this change.'
        void set({ changes: getWaiting().changes.map((ch) => (ch.id === change.id ? { ...ch, error } : ch)) }).catch(() => {})
        continue
      }
    }
    await deps.beforeSaved(change.listId)
    // No "await" between these steps, so that no screen shows the item two times or not at all.
    deps.saved({ ...change, itemId })
    if (change.kind === 'add') realIds.set(change.itemId, itemId)
    void set({ state: 'ok', changes: drop(change.id).map((ch) => (ch.itemId === change.itemId ? { ...ch, itemId } : ch)) }).catch(() => {})
    sent++
  }
}
