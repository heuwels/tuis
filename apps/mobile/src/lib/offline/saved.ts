// The last answers of the server that the app needs to open and to show the
// shopping lists with no connection. All other data needs the server.
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import { ApiError } from '@/api/http'
import { getItem, setItem } from '@/lib/storage'

const KEY = 'tuis:offline'
const SAVE_MS = 300

type Entry = [key: QueryKey, data: unknown]
interface Saved {
  server: string
  entries: Entry[]
}

const isList = (key: QueryKey) => key[0] === 'shopping' && key[1] === 'list'
const mustKeep = (key: QueryKey) => key[0] === 'users' || key[0] === 'households' || isList(key) || (key[0] === 'shopping' && key[1] === 'lists')

let stop: () => void = () => {}

function save(client: QueryClient, server: string) {
  const lists = client.getQueryData<{ id: number }[]>(['shopping', 'lists'])
  const entries = client
    .getQueryCache()
    .getAll()
    .filter((q) => q.state.data !== undefined && mustKeep(q.queryKey))
    // A list that someone deleted must not stay on this device.
    .filter((q) => !isList(q.queryKey) || !lists || lists.some((l) => l.id === q.queryKey[2]))
    .map((q): Entry => [q.queryKey, q.state.data])
  setItem(KEY, JSON.stringify({ server, entries } satisfies Saved))
}

/** Put the saved data of this server in the cache, and save each new answer from now on. */
export function loadSaved(client: QueryClient, server: string): void {
  stop()
  // The demo starts again each time the app opens.
  if (server === 'demo') return
  try {
    const saved = JSON.parse(getItem(KEY) ?? 'null') as Saved | null
    if (saved?.server === server) {
      // The data is old, so that each query asks the server at once. The time
      // must not be 0: the query would then show as "pending".
      for (const [key, data] of saved.entries) client.setQueryData(key, data, { updatedAt: 1 })
    }
  } catch {
    // Start with no saved data.
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success' || !mustKeep(event.query.queryKey)) return
    clearTimeout(timer)
    timer = setTimeout(() => save(client, server), SAVE_MS)
  })
  stop = () => {
    clearTimeout(timer)
    unsubscribe()
    stop = () => {}
  }
}

/** Forget the data, for example when the person disconnects this device. */
export function clearSaved(): void {
  stop()
  setItem(KEY, null)
}

/**
 * True if the app cannot go on. With no server, it goes on with the data that
 * is on this device. A device that the server refuses must pair again.
 */
export function mustStop(query: { isError: boolean; data: unknown; error: unknown }): boolean {
  if (!query.isError) return false
  return !query.data || (query.error instanceof ApiError && (query.error.status === 401 || query.error.status === 403))
}
