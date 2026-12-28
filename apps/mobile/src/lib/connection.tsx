import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'
import { httpTransport, fetchServerInfo, type Transport } from '@/api/http'
import { demoTransport } from '@/demo/server'
import { clearSaved, loadSaved } from './offline/saved'
import { serverKey } from './offline/server'
import { resetReminders } from './reminders/sync'
import { getItem, getSecret, setItem, setSecret } from './storage'

export type Connection =
  | { mode: 'server'; server: string; token: string | null }
  | { mode: 'demo' }

const KEY_MODE = 'tuis:mode'
const KEY_SERVER = 'tuis:server'
const KEY_TOKEN = 'tuis:token'
const KEY_USER = 'tuis:user'
const KEY_HOUSEHOLD = 'tuis:household'

interface ConnectionValue {
  ready: boolean
  connection: Connection | null
  transport: Transport
  connect: (connection: Connection) => Promise<void>
  disconnect: () => Promise<void>
}

const notConnected: Transport = async () => {
  throw new Error('Tuis is not connected to a server.')
}

const ConnectionContext = createContext<ConnectionValue>({
  ready: false,
  connection: null,
  transport: notConnected,
  connect: async () => {},
  disconnect: async () => {},
})

export const useConnection = () => useContext(ConnectionContext)
export const useTransport = () => useContext(ConnectionContext).transport

/** On the web, the Tuis server can serve this app. Then the app uses the same origin and the browser session. */
async function sameOriginServer(): Promise<string | null> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null
  const origin = window.location.origin
  // The Expo dev server does not serve the API.
  if (process.env.EXPO_PUBLIC_TUIS_SERVER) return null
  try {
    await fetchServerInfo(origin)
    return origin
  } catch {
    return null
  }
}

async function loadConnection(): Promise<Connection | null> {
  const mode = getItem(KEY_MODE)
  if (mode === 'demo') return { mode: 'demo' }
  const server = getItem(KEY_SERVER)
  if (mode === 'server' && server) return { mode: 'server', server, token: await getSecret(KEY_TOKEN) }
  const sameOrigin = await sameOriginServer()
  if (sameOrigin) return { mode: 'server', server: sameOrigin, token: null }
  const devServer = process.env.EXPO_PUBLIC_TUIS_SERVER
  if (devServer) return { mode: 'server', server: devServer, token: process.env.EXPO_PUBLIC_TUIS_TOKEN ?? null }
  return null
}

export function ConnectionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [ready, setReady] = useState(false)
  const [connection, setConnection] = useState<Connection | null>(null)

  useEffect(() => {
    let cancelled = false
    void loadConnection().then((c) => {
      if (cancelled) return
      // Show what this device has. The queries then ask the server for the new data.
      if (c) loadSaved(queryClient, serverKey(c))
      setConnection(c)
      setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [queryClient])

  const connect = useCallback(
    async (next: Connection) => {
      queryClient.clear()
      clearSaved()
      // The reminders were for the old server.
      await resetReminders().catch(() => {})
      setItem(KEY_USER, null)
      setItem(KEY_HOUSEHOLD, null)
      setItem(KEY_MODE, next.mode)
      if (next.mode === 'server') {
        setItem(KEY_SERVER, next.server)
        await setSecret(KEY_TOKEN, next.token)
      } else {
        setItem(KEY_SERVER, null)
        await setSecret(KEY_TOKEN, null)
      }
      loadSaved(queryClient, serverKey(next))
      setConnection(next)
    },
    [queryClient],
  )

  const disconnect = useCallback(async () => {
    queryClient.clear()
    clearSaved()
    await resetReminders().catch(() => {})
    for (const key of [KEY_MODE, KEY_SERVER, KEY_USER, KEY_HOUSEHOLD]) setItem(key, null)
    await setSecret(KEY_TOKEN, null)
    setConnection(null)
  }, [queryClient])

  const transport = useMemo<Transport>(() => {
    if (!connection) return notConnected
    if (connection.mode === 'demo') return demoTransport()
    return httpTransport({ server: connection.server, token: connection.token })
  }, [connection])

  const value = useMemo(() => ({ ready, connection, transport, connect, disconnect }), [ready, connection, transport, connect, disconnect])
  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>
}

export const storageKeys = { user: KEY_USER, household: KEY_HOUSEHOLD, mode: KEY_MODE, server: KEY_SERVER, token: KEY_TOKEN }
