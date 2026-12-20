import { describe, expect, it, vi } from 'vitest'
import { ApiError, fetchServerInfo, httpTransport, normaliseServer, pairDevice, parsePairingLink, REQUEST_TIMEOUT_MS, shouldRetry } from '@/api/http'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('normaliseServer', () => {
  it.each([
    ['tuis.example.com', 'https://tuis.example.com'],
    ['https://tuis.example.com/', 'https://tuis.example.com'],
    ['192.168.1.20:3000', 'http://192.168.1.20:3000'],
    ['localhost:3001', 'http://localhost:3001'],
    ['nas.local:6969', 'http://nas.local:6969'],
    ['  http://Home:3000/tuis/  ', 'http://home:3000/tuis'],
  ])('%s becomes %s', (input, expected) => {
    expect(normaliseServer(input)).toBe(expected)
  })

  it('refuses an empty address', () => {
    expect(() => normaliseServer('  ')).toThrow()
  })
})

describe('parsePairingLink', () => {
  it('reads the QR code from the server settings', () => {
    expect(parsePairingLink('tuis://pair?server=http%3A%2F%2F192.168.1.20%3A3000&code=ABCDEFGH')).toEqual({ server: 'http://192.168.1.20:3000', code: 'ABCDEFGH' })
  })

  it('removes dashes and spaces from the code', () => {
    expect(parsePairingLink('tuis://pair?server=https%3A%2F%2Ft.example&code=abcd-efgh')?.code).toBe('ABCDEFGH')
  })

  it('refuses other QR codes', () => {
    expect(parsePairingLink('https://example.com')).toBeNull()
    expect(parsePairingLink('tuis://pair?server=x')).toBeNull()
  })
})

describe('httpTransport', () => {
  it('sends the token and the JSON body', async () => {
    let seen: RequestInit | undefined
    let url = ''
    const t = httpTransport({
      server: 'https://t.example',
      token: 'tuis_abc',
      fetchImpl: (async (u: string, init: RequestInit) => {
        url = u
        seen = init
        return json(201, { success: true, id: 4 })
      }) as unknown as typeof fetch,
    })
    await expect(t('POST', '/api/shopping/items', { listId: 1, name: 'Milk' })).resolves.toEqual({ success: true, id: 4 })
    expect(url).toBe('https://t.example/api/shopping/items')
    expect((seen?.headers as Record<string, string>).Authorization).toBe('Bearer tuis_abc')
    expect(seen?.body).toBe('{"listId":1,"name":"Milk"}')
  })

  it('makes the server error into an ApiError', async () => {
    const t = httpTransport({ server: 'https://t.example', token: null, fetchImpl: (async () => json(403, { error: 'Insufficient scope' })) as unknown as typeof fetch })
    await expect(t('GET', '/api/tasks')).rejects.toMatchObject({ status: 403, message: 'Insufficient scope' })
  })

  it('makes a network failure into an ApiError with status 0', async () => {
    const t = httpTransport({
      server: 'https://t.example',
      token: null,
      fetchImpl: (async () => {
        throw new TypeError('Network request failed')
      }) as unknown as typeof fetch,
    })
    const error = (await t('GET', '/api/info').catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(0)
  })
})

describe('timeouts and retries', () => {
  it('marks a request that timed out', async () => {
    const fetchImpl = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
      })) as unknown as typeof fetch
    vi.useFakeTimers()
    const call = httpTransport({ server: 'http://tuis.test', token: null, fetchImpl })('GET', '/api/info').catch((e: unknown) => e)
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS + 1)
    vi.useRealTimers()
    const error = (await call) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.timedOut).toBe(true)
    expect(error.message).toContain('VPN')
  })

  it('retries a failed connection once, and never a timeout or a server answer', () => {
    expect(shouldRetry(0, new ApiError(0, 'no connection'))).toBe(true)
    expect(shouldRetry(1, new ApiError(0, 'no connection'))).toBe(false)
    expect(shouldRetry(0, new ApiError(0, 'slow', true))).toBe(false)
    expect(shouldRetry(0, new ApiError(500, 'error'))).toBe(false)
  })
})

describe('server info and pairing', () => {
  it('accepts a Tuis server', async () => {
    const info = await fetchServerInfo('https://t.example', (async () => json(200, { name: 'Tuis', apiVersion: 1, needsSetup: false, passwordRequired: true })) as unknown as typeof fetch)
    expect(info.passwordRequired).toBe(true)
  })

  it('refuses a different server', async () => {
    await expect(fetchServerInfo('https://t.example', (async () => json(200, { hello: 'world' })) as unknown as typeof fetch)).rejects.toThrow(/not a Tuis server/)
  })

  it('refuses a newer API version', async () => {
    await expect(fetchServerInfo('https://t.example', (async () => json(200, { name: 'Tuis', apiVersion: 99 })) as unknown as typeof fetch)).rejects.toThrow(/newer/)
  })

  it('returns the device token', async () => {
    const fetchImpl = (async () => json(201, { id: 1, name: 'Device: Phone', token: 'tuis_' + 'a'.repeat(64), scopes: [] })) as unknown as typeof fetch
    await expect(pairDevice('https://t.example', { deviceName: 'Phone', code: 'ABCDEFGH' }, fetchImpl)).resolves.toMatch(/^tuis_/)
  })
})
