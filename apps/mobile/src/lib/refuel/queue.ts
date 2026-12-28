// The fill-ups that wait for the server. A fill goes in the queue first, then
// to the server, so no fill is lost at a pump with no reception. Each fill has
// its own ID, so the server does not save it two times.
import { ApiError } from '@/api/http'
import type { FuelWriteRequest } from '@/api/vehicles'
import type { Connection } from '@/lib/connection'
import { getItem, saveItem } from '@/lib/storage'

export interface QueuedPhoto {
  /** The name of the file on this device. */
  file: string
  /** The upload key, after the server has the photo. */
  key?: string
  /** How many times the photo failed while the server did answer. */
  failures?: number
}

export interface QueuedFill {
  clientId: string
  /** The server that the fill is for. */
  server: string
  vehicleId: number
  vehicleName: string
  body: FuelWriteRequest
  photos: QueuedPhoto[]
  /** The answer of the server, when it refused the fill. */
  error: string | null
}

const KEY = 'tuis:refuel:queue'

export const serverKey = (c: Connection): string => (c.mode === 'demo' ? 'demo' : c.server)

let cache: { text: string | null; list: QueuedFill[] } = { text: null, list: [] }
const listeners = new Set<() => void>()

/** The queue. It returns the same array until the queue changes. */
export function queuedFills(): QueuedFill[] {
  const text = getItem(KEY)
  if (text !== cache.text) {
    let list: QueuedFill[] = []
    try {
      const value: unknown = JSON.parse(text ?? '[]')
      if (Array.isArray(value)) list = value as QueuedFill[]
    } catch {
      // Start with an empty queue.
    }
    cache = { text, list }
  }
  return cache.list
}

export function subscribeQueue(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Throws if the device cannot save, so that the screen can say so. */
async function write(list: QueuedFill[]): Promise<void> {
  await saveItem(KEY, JSON.stringify(list))
  listeners.forEach((l) => l())
}

export const addFill = (fill: QueuedFill): Promise<void> => write([...queuedFills(), fill])
export const removeFill = (clientId: string): Promise<void> => write(queuedFills().filter((f) => f.clientId !== clientId))
const changeFill = (clientId: string, change: Partial<QueuedFill>): Promise<void> => write(queuedFills().map((f) => (f.clientId === clientId ? { ...f, ...change } : f)))

/** Send a fill to a different server, for example after the address of the server changed. */
export const moveFill = (fill: QueuedFill, server: string, vehicleId: number): Promise<void> =>
  changeFill(fill.clientId, { server, vehicleId, error: null, photos: fill.photos.map(({ file }) => ({ file })) })

/** After this number of failures, the fill goes without the photo. */
const MAX_PHOTO_FAILURES = 3

export interface SendDeps {
  server: string
  /** Send a photo and give its key, or null if the file is gone. */
  upload: (file: string) => Promise<string | null>
  /** True if the server answers. */
  reachable: () => Promise<boolean>
  post: (vehicleId: number, body: FuelWriteRequest) => Promise<unknown>
  /** The server has the photo, so the copy on this device can go. */
  drop: (photo: QueuedPhoto) => void
}

let running: Promise<number> | null = null

/** Send each fill for this server. It returns the number of fills that the server saved. */
export function sendFills(deps: SendDeps): Promise<number> {
  running ??= send(deps).finally(() => {
    running = null
  })
  return running
}

async function send({ server, upload, reachable, post, drop }: SendDeps): Promise<number> {
  const tried = new Set<string>()
  let sent = 0
  for (;;) {
    // Read the queue each time: a new fill can come in during a send.
    const fill = queuedFills().find((f) => f.server === server && !tried.has(f.clientId))
    if (!fill) return sent
    tried.add(fill.clientId)
    try {
      const photos: QueuedPhoto[] = []
      for (const [i, photo] of fill.photos.entries()) {
        let key: string | null
        try {
          key = photo.key ?? (await upload(photo.file))
        } catch (e) {
          const status = e instanceof ApiError ? e.status : 400
          // The device is not paired, or the server has a fault. The photo is not the problem.
          if (status === 401 || status === 403 || status >= 500) throw e
          if (status === 0) {
            if (!(await reachable())) throw e
            const failures = (photo.failures ?? 0) + 1
            if (failures < MAX_PHOTO_FAILURES) {
              await changeFill(fill.clientId, { photos: [...photos, { ...photo, failures }, ...fill.photos.slice(i + 1)] })
              throw e
            }
          }
          // The numbers are more important than the photo.
          key = null
        }
        // A photo that is gone must not stop the fill.
        if (!key) continue
        photos.push({ ...photo, key })
        if (!photo.key) await changeFill(fill.clientId, { photos: [...photos, ...fill.photos.slice(i + 1)] })
      }
      await post(fill.vehicleId, { ...fill.body, clientId: fill.clientId, photos: photos.map((p) => p.key!) })
      await removeFill(fill.clientId)
      photos.forEach(drop)
      sent++
    } catch (e) {
      // No answer: the other fills will fail too, so try them all later.
      if (e instanceof ApiError && e.status === 0) return sent
      await changeFill(fill.clientId, { error: e instanceof Error ? e.message : 'The server did not accept this fill-up.' })
    }
  }
}
