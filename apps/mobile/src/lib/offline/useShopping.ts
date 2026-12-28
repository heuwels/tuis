import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo } from 'react'
import { AppState } from 'react-native'
import { keys, useApi, useShoppingLists } from '@/api/hooks'
import type { ShoppingListSummary, ShoppingListWithItems } from '@/api/types'
import { useConnection } from '@/lib/connection'
import { showToast } from '@/lib/toast'
import { addItem, applyChanges, editItem, getWaiting, removeItems, sendChanges, type ItemPatch } from './changes'
import { serverKey } from './server'
import { useWaitingChanges } from './useWaitingChanges'

/** The function that sends the waiting changes to this server. */
export function useSendChanges() {
  const api = useApi()
  const client = useQueryClient()
  const { connection } = useConnection()
  const server = connection ? serverKey(connection) : ''
  return useCallback(async () => {
    if (!server) return 0
    const sent = await sendChanges({
      server,
      add: api.shopping.addItem,
      update: api.shopping.updateItem,
      remove: api.shopping.removeItem,
      beforeSaved: async (listId) => {
        await Promise.all([keys.shoppingList(listId), keys.shoppingLists].map((queryKey) => client.cancelQueries({ queryKey })))
      },
      saved: (change) => {
        const list = client.setQueryData<ShoppingListWithItems>(
          keys.shoppingList(change.listId),
          (l) => l && { ...l, items: applyChanges(l.items.filter((i) => change.kind !== 'add' || i.id !== change.itemId), change.listId, [change]) },
        )
        if (!list) return
        const counts = { itemCount: list.items.length, checkedCount: list.items.filter((i) => i.checked).length }
        client.setQueryData<ShoppingListSummary[]>(keys.shoppingLists, (all) => all?.map((l) => (l.id === list.id ? { ...l, ...counts } : l)))
      },
    })
    if (sent > 0) await Promise.all([client.invalidateQueries({ queryKey: ['shopping'] }), client.invalidateQueries({ queryKey: ['meals', 'ingredients'] })])
    return sent
  }, [api, client, server])
}

/** Change the items of a list. Each change is on the device at once, and goes to the server after that. */
export function useChangeItems(listId: number) {
  const client = useQueryClient()
  const { connection } = useConnection()
  const send = useSendChanges()
  const server = connection ? serverKey(connection) : ''
  return useMemo(() => {
    const to = { server, listId }
    const item = (id: number) => {
      const items = client.getQueryData<ShoppingListWithItems>(keys.shoppingList(listId))?.items ?? []
      return { id, name: items.find((i) => i.id === id)?.name ?? getWaiting().changes.find((ch) => ch.itemId === id)?.name ?? '' }
    }
    const run = (saving: Promise<void>) => {
      saving.catch(() => showToast('This device could not save the change. Keep Tuis open until it reaches your server.'))
      void send()
    }
    return {
      add: (value: { name: string; quantity: string | null; addedBy: number | null }) => run(addItem(to, value)),
      edit: (id: number, patch: ItemPatch) => run(editItem(to, item(id), patch)),
      remove: (ids: number[]) => run(removeItems(to, ids.map(item))),
    }
  }, [client, listId, send, server])
}

const RETRY_MS = 30_000

/**
 * Sends the changes when the app opens, when it comes back to the front, and
 * each 30 seconds while one waits. It also gets the items of each list, so
 * that all the lists are on this device before the person goes to the shop.
 */
export function useShoppingSync() {
  const api = useApi()
  const client = useQueryClient()
  const send = useSendChanges()
  const { changes } = useWaitingChanges()
  const lists = useShoppingLists()

  useEffect(() => {
    void send()
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void send()
    })
    return () => sub.remove()
  }, [send])

  // A change that the server refused needs a person, so it does not start the timer.
  const waiting = changes.some((ch) => !ch.error)
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void send(), RETRY_MS)
    return () => clearInterval(timer)
  }, [waiting, send])

  const ids = lists.isSuccess ? lists.data?.map((l) => l.id).join(',') : ''
  useEffect(() => {
    if (!ids) return
    for (const id of ids.split(',').map(Number)) void client.prefetchQuery({ queryKey: keys.shoppingList(id), queryFn: () => api.shopping.list(id), staleTime: 30_000 })
  }, [ids, lists.dataUpdatedAt, api, client])
}
