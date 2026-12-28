import { useMemo, useSyncExternalStore } from 'react'
import { useConnection } from '@/lib/connection'
import { getWaiting, subscribeWaiting } from './changes'
import { serverKey } from './server'

/** The shopping changes that wait on this device. */
export function useWaitingChanges() {
  const { connection } = useConnection()
  const { changes: all, state } = useSyncExternalStore(subscribeWaiting, getWaiting, getWaiting)
  const server = connection ? serverKey(connection) : ''
  const changes = useMemo(() => all.filter((ch) => ch.server === server), [all, server])
  // A server can change its address. Its changes must not go out of sight.
  const elsewhere = useMemo(() => (server === 'demo' ? [] : all.filter((ch) => ch.server !== server && ch.server !== 'demo')), [all, server])
  return { server, changes, elsewhere, state }
}
