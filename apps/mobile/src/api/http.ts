// The transport layer. The app calls the API through a Transport, so the same
// screens work against a real Tuis server and against the demo server.

export type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export type Transport = <T>(method: Method, path: string, body?: unknown) => Promise<T>

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    /** True when the server did not answer within REQUEST_TIMEOUT_MS. */
    readonly timedOut = false,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/**
 * Retry a query once when the connection failed at once. Do not retry an
 * answer from the server, or a request that timed out: it waited long
 * enough, and the screen must show the error.
 */
export function shouldRetry(failures: number, error: unknown): boolean {
  if (error instanceof ApiError && (error.status > 0 || error.timedOut)) return false
  return failures < 1
}

export const REQUEST_TIMEOUT_MS = 15_000

/** Make a server address into an origin with no trailing slash. */
export function normaliseServer(input: string): string {
  let value = input.trim()
  if (!value) throw new Error('Type the address of your Tuis server.')
  if (!/^https?:\/\//i.test(value)) {
    // Local addresses usually have no certificate.
    const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local(:|\/|$)/i.test(value)
    value = `${local ? 'http' : 'https'}://${value}`
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error('This is not a valid server address.')
  }
  const path = url.pathname.replace(/\/+$/, '')
  return `${url.protocol}//${url.host}${path}`
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown; message?: unknown }
    if (typeof data.error === 'string') return data.error
    if (typeof data.message === 'string') return data.message
  } catch {
    // The body is not JSON.
  }
  if (res.status === 401) return 'The server did not accept this device. Pair the device again.'
  if (res.status === 403) return 'This device does not have permission for that.'
  if (res.status === 404) return 'The server could not find that item.'
  return `The server sent an error (${res.status}).`
}

export interface HttpOptions {
  server: string
  token: string | null
  fetchImpl?: typeof fetch
}

export function httpTransport({ server, token, fetchImpl = fetch }: HttpOptions): Transport {
  return async <T>(method: Method, path: string, body?: unknown): Promise<T> => {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (token) headers.Authorization = `Bearer ${token}`
    if (body !== undefined) headers['Content-Type'] = 'application/json'

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    let res: Response
    try {
      res = await fetchImpl(`${server}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        // Same-origin web builds use the browser session cookie.
        credentials: 'same-origin',
      })
    } catch (e) {
      const aborted = e instanceof Error && e.name === 'AbortError'
      throw new ApiError(
        0,
        aborted ? 'The server did not answer in time. Check that this device can reach it, for example that the VPN is on.' : 'Tuis cannot connect to the server. Check the address and the network.',
        aborted,
      )
    } finally {
      clearTimeout(timer)
    }
    if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
    if (res.status === 204) return undefined as T
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  }
}

export interface ServerInfo {
  name: string
  apiVersion: number
  needsSetup: boolean
  passwordRequired: boolean
}

export const SUPPORTED_API_VERSION = 1

/** Check that an address is a Tuis server that this app can use. */
export async function fetchServerInfo(server: string, fetchImpl: typeof fetch = fetch): Promise<ServerInfo> {
  const info = await httpTransport({ server, token: null, fetchImpl })<Partial<ServerInfo>>('GET', '/api/info')
  if (info?.name !== 'Tuis' || typeof info.apiVersion !== 'number') {
    throw new ApiError(0, 'This address is not a Tuis server, or the server is too old. Update the server.')
  }
  if (info.apiVersion > SUPPORTED_API_VERSION) {
    throw new ApiError(0, 'This server is newer than the app. Update the app.')
  }
  return info as ServerInfo
}

export interface PairingLink {
  server: string
  code: string
}

/** Read a pairing QR code: tuis://pair?server=<url>&code=<code>. */
export function parsePairingLink(value: string): PairingLink | null {
  const match = /^tuis:\/\/+pair\/?\?(.*)$/i.exec(value.trim())
  if (!match) return null
  const params = new URLSearchParams(match[1])
  const server = params.get('server')
  const code = params.get('code')
  if (!server || !code) return null
  try {
    return { server: normaliseServer(server), code: code.toUpperCase().replace(/[\s-]/g, '') }
  } catch {
    return null
  }
}

export interface PairResult {
  token: string
}

export async function pairDevice(
  server: string,
  credentials: { deviceName: string; code?: string; password?: string },
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  const res = await httpTransport({ server, token: null, fetchImpl })<PairResult>('POST', '/api/pair', credentials)
  if (!res?.token) throw new ApiError(0, 'The server did not send a device token.')
  return res.token
}
