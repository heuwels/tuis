import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { useVehicles, vehicleKeys } from '@/api/vehicles'
import { useConnection } from '@/lib/connection'
import { knownCars, rememberCars, toCar } from './cars'
import { queuedFills, serverKey, subscribeQueue } from './queue'
import { sendWaitingFills } from './send'

/** The fills of this server that wait on this device, and the function that sends them. */
export function useFuelQueue() {
  const { connection, transport } = useConnection()
  const client = useQueryClient()
  const all = useSyncExternalStore(subscribeQueue, queuedFills, queuedFills)
  const server = connection ? serverKey(connection) : null
  const fills = useMemo(() => all.filter((f) => f.server === server), [all, server])

  // A server can change its address. Its fills must not go out of sight.
  const elsewhere = useMemo(() => (server === null || server === 'demo' ? [] : all.filter((f) => f.server !== server && f.server !== 'demo')), [all, server])

  const send = useCallback(async () => {
    if (!connection) return 0
    const sent = await sendWaitingFills(connection, transport)
    if (sent > 0) await client.invalidateQueries({ queryKey: vehicleKeys.all })
    return sent
  }, [connection, transport, client])

  return { fills, elsewhere, server, send }
}

const RETRY_MS = 30_000

/**
 * Sends the fills when the app opens, when it comes back to the front, and
 * each 30 seconds while one waits. It also keeps the list of vehicles on this
 * device, for the next fill-up with no reception.
 */
export function useFuelSync() {
  const { connection } = useConnection()
  const { fills, send } = useFuelQueue()
  const vehicles = useVehicles('')
  const server = connection ? serverKey(connection) : ''
  const cars = useMemo(() => (vehicles.data ? vehicles.data.map(toCar) : knownCars(server)), [vehicles.data, server])

  useEffect(() => {
    if (vehicles.data && !vehicles.isPlaceholderData) rememberCars(server, vehicles.data.map(toCar))
  }, [vehicles.data, vehicles.isPlaceholderData, server])

  useEffect(() => {
    void send()
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void send()
    })
    return () => sub.remove()
  }, [send])

  // A fill that the server refused needs a person, so it does not start the timer.
  const waiting = fills.some((f) => !f.error)
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void send(), RETRY_MS)
    return () => clearInterval(timer)
  }, [waiting, send])

  return { cars, vehicles, fills, send }
}
