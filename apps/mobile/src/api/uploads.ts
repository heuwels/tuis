// File uploads. The JSON transport cannot send a file, so this module posts
// multipart form data to POST /api/uploads with fetch. See
// src/app/api/uploads/route.ts on the server: the form has a "file" part and an
// optional "category" part, and the answer is { key, url }. The app stores the key,
// as the web app did, and src/lib/recipes.ts imageSource makes the key into a URL.
import type { Connection } from '@/lib/connection'
import { fileBytes } from '@/lib/fileBytes'
import { imageSource } from '@/lib/recipes'
import { ApiError, type Transport } from './http'

/** A file from the image picker, or from any other source. */
export interface PickedFile {
  uri: string
  name?: string | null
  type?: string | null
  /** The browser File. The image picker gives it on the web. */
  file?: Blob | null
  /** The file data as Base64, if the picker read it. The demo uses it. */
  base64?: string | null
}

export interface UploadResult {
  key: string
  url: string
}

export const UPLOAD_TIMEOUT_MS = 60_000

/** The types that the server accepts. */
export const UPLOAD_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  pdf: 'application/pdf',
}

const ACCEPTED = new Set(Object.values(UPLOAD_TYPES))

function extension(value: string | null | undefined): string | null {
  const match = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(value ?? '')
  return match ? match[1].toLowerCase() : null
}

/** The media type of a file: the given type, or the type from the file extension. */
export function fileType(file: PickedFile): string | null {
  if (file.type && file.type.includes('/')) return file.type.toLowerCase()
  const dataType = /^data:([^;,]+)/.exec(file.uri)?.[1]
  if (dataType) return dataType.toLowerCase()
  const ext = extension(file.name) ?? extension(file.uri)
  return ext ? (UPLOAD_TYPES[ext] ?? null) : null
}

/** A file name with an extension that agrees with the type. */
export function fileName(file: PickedFile): string {
  const type = fileType(file)
  const ext = Object.entries(UPLOAD_TYPES).find(([, t]) => t === type)?.[0] ?? 'jpg'
  const name = (file.name ?? '').trim() || `photo.${ext}`
  return extension(name) ? name : `${name}.${ext}`
}

/** An error message if the server cannot accept the file, or null. */
export function uploadProblem(file: PickedFile): string | null {
  const type = fileType(file)
  if (!type || !ACCEPTED.has(type)) return 'Choose a JPEG, PNG, WebP or GIF image.'
  return null
}

/** True for an address of a file on this device or in this browser. The demo stores these. */
export function isLocalUri(value: string | null | undefined): boolean {
  return !!value && /^(data:|blob:|file:|content:|ph:|assets-library:)/i.test(value)
}

/** The image source for a stored image: an upload key, a web address or a local file. */
export function storedImageSource(connection: Connection | null, value: string | null | undefined): { uri: string; headers?: Record<string, string> } | null {
  if (isLocalUri(value)) return { uri: value! }
  return imageSource(connection, value)
}

/** The value that the demo stores for a file: a data URI if it can, else the local URI. */
export function demoUpload(file: PickedFile): UploadResult {
  const type = fileType(file) ?? 'image/jpeg'
  const value = file.base64 ? `data:${type};base64,${file.base64}` : file.uri
  return { key: value, url: value }
}

async function errorMessage(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown }
    if (typeof data.error === 'string') return data.error
  } catch {
    // The body is not JSON.
  }
  if (res.status === 401) return 'The server did not accept this device. Pair the device again.'
  if (res.status === 413) return 'The file is too large.'
  return `The server sent an error (${res.status}).`
}

export interface UploadOptions {
  category?: string
  fetchImpl?: typeof fetch
}

/** A file part for the fetch of Expo. It refuses the { uri, name, type } of React Native, and calls bytes() instead. */
interface NativePart {
  name: string
  type: string
  bytes: () => Promise<Uint8Array>
}

/** Make the form data part for a file. The web needs a Blob. */
async function filePart(file: PickedFile, fetchImpl: typeof fetch): Promise<{ blob: Blob } | { native: NativePart }> {
  if (file.file) return { blob: file.file }
  if (/^(blob:|data:)/i.test(file.uri)) return { blob: await (await fetchImpl(file.uri)).blob() }
  // Read the file here, so that a file problem does not look like a network problem.
  const data = await fileBytes(file.uri).catch(() => {
    throw new ApiError(400, 'Tuis could not read the photo on this device.')
  })
  return { native: { name: fileName(file), type: fileType(file) ?? 'image/jpeg', bytes: async () => data } }
}

export interface PostOptions {
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

/** Post a file and some text fields as form data. Returns the JSON of the server. */
async function sendForm<T>(connection: Extract<Connection, { mode: 'server' }>, path: string, file: PickedFile, fields: Record<string, string>, { fetchImpl = fetch, timeoutMs = UPLOAD_TIMEOUT_MS }: PostOptions): Promise<T> {
  const form = new FormData()
  const part = await filePart(file, fetchImpl)
  if ('blob' in part) form.append('file', part.blob, fileName(file))
  else form.append('file', part.native as unknown as Blob)
  for (const [name, value] of Object.entries(fields)) form.append(name, value)

  // No Content-Type header: fetch adds it with the multipart boundary.
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (connection.token) headers.Authorization = `Bearer ${connection.token}`

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetchImpl(`${connection.server}${path}`, {
      method: 'POST',
      headers,
      body: form,
      signal: controller.signal,
      // Same-origin web builds use the browser session cookie.
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError(0, controller.signal.aborted ? 'The server did not answer in time.' : 'Tuis cannot connect to the server. Check the address and the network.')
  } finally {
    clearTimeout(timer)
  }
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res))
  return (await res.json()) as T
}

/** Upload a photo. In the demo, the file stays on the device. */
export async function uploadFile(connection: Connection | null, file: PickedFile, { category = 'general', fetchImpl }: UploadOptions = {}): Promise<UploadResult> {
  const problem = uploadProblem(file)
  if (problem) throw new ApiError(400, problem)
  if (!connection) throw new ApiError(0, 'Tuis is not connected to a server.')
  if (connection.mode === 'demo') return demoUpload(file)
  const data = await sendForm<Partial<UploadResult>>(connection, '/api/uploads', file, { category }, { fetchImpl })
  if (!data?.key) throw new ApiError(0, 'The server did not send the address of the file.')
  return { key: data.key, url: data.url ?? `/api/uploads/${data.key}` }
}

/** Add a file to a record. The demo gets the facts of the file as JSON, and the file stays on the device. */
export async function postFile<T>(connection: Connection | null, transport: Transport, path: string, file: PickedFile, fields: Record<string, string>, options: PostOptions = {}): Promise<T> {
  const type = fileType(file)
  if (!type || !ACCEPTED.has(type)) throw new ApiError(400, 'Choose a PDF, or a JPEG, PNG, WebP or GIF image.')
  if (!connection) throw new ApiError(0, 'Tuis is not connected to a server.')
  if (connection.mode === 'demo') return transport<T>('POST', path, { ...fields, name: fileName(file), contentType: type, size: file.file?.size ?? 0, url: file.uri })
  return sendForm<T>(connection, path, file, fields, options)
}
