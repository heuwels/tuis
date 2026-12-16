import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/http'
import { demoUpload, fileName, fileType, isLocalUri, storedImageSource, uploadFile, uploadProblem } from '@/api/uploads'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const server = { mode: 'server' as const, server: 'https://tuis.example.com', token: 'abc' }

describe('fileType and fileName', () => {
  it('uses the given type first', () => {
    expect(fileType({ uri: 'file:///x', type: 'image/PNG' })).toBe('image/png')
  })
  it('reads the type of a data URI', () => {
    expect(fileType({ uri: 'data:image/webp;base64,AAAA' })).toBe('image/webp')
  })
  it('finds the type from the name or the address', () => {
    expect(fileType({ uri: 'file:///a/b', name: 'IMG_1.JPG' })).toBe('image/jpeg')
    expect(fileType({ uri: 'file:///a/b/photo.png?x=1' })).toBe('image/png')
    expect(fileType({ uri: 'file:///a/b' })).toBeNull()
  })
  it('makes a name with an extension', () => {
    expect(fileName({ uri: 'file:///x', type: 'image/png' })).toBe('photo.png')
    expect(fileName({ uri: 'file:///x', name: 'cake', type: 'image/jpeg' })).toBe('cake.jpg')
    expect(fileName({ uri: 'file:///x', name: 'cake.webp' })).toBe('cake.webp')
  })
})

describe('uploadProblem', () => {
  it('accepts the image types of the server', () => {
    expect(uploadProblem({ uri: 'x.jpg' })).toBeNull()
    expect(uploadProblem({ uri: 'x', type: 'image/gif' })).toBeNull()
  })
  it('refuses other types', () => {
    expect(uploadProblem({ uri: 'x.heic' })).toMatch(/JPEG/)
    expect(uploadProblem({ uri: 'x', type: 'video/mp4' })).toMatch(/JPEG/)
  })
})

describe('local images', () => {
  it('knows a local address', () => {
    expect(isLocalUri('data:image/png;base64,AA')).toBe(true)
    expect(isLocalUri('blob:http://localhost/1')).toBe(true)
    expect(isLocalUri('file:///tmp/a.jpg')).toBe(true)
    expect(isLocalUri('https://example.com/a.jpg')).toBe(false)
    expect(isLocalUri('recipes/abc.jpg')).toBe(false)
    expect(isLocalUri(null)).toBe(false)
  })
  it('shows a local image in the demo, and an upload key on a server', () => {
    expect(storedImageSource({ mode: 'demo' }, 'data:image/png;base64,AA')).toEqual({ uri: 'data:image/png;base64,AA' })
    expect(storedImageSource(server, 'recipes/abc.jpg')).toEqual({ uri: 'https://tuis.example.com/api/uploads/recipes/abc.jpg', headers: { Authorization: 'Bearer abc' } })
    expect(storedImageSource({ mode: 'demo' }, 'recipes/abc.jpg')).toBeNull()
  })
  it('makes a data URI in the demo when it has the data', () => {
    expect(demoUpload({ uri: 'file:///a.png', base64: 'AAAA' })).toEqual({ key: 'data:image/png;base64,AAAA', url: 'data:image/png;base64,AAAA' })
    expect(demoUpload({ uri: 'blob:x', type: 'image/jpeg' }).key).toBe('blob:x')
  })
})

describe('uploadFile', () => {
  it('does not call the network in the demo', async () => {
    const fetchImpl = vi.fn()
    const r = await uploadFile({ mode: 'demo' }, { uri: 'file:///a.jpg', base64: 'BB' }, { fetchImpl })
    expect(r.key).toBe('data:image/jpeg;base64,BB')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('posts the file as form data with the token', async () => {
    const fetchImpl = vi.fn(async () => json(200, { key: 'recipes/k.png', url: '/api/uploads/recipes/k.png' }))
    const file = new Blob(['x'], { type: 'image/png' })
    const r = await uploadFile(server, { uri: 'blob:x', name: 'cake.png', type: 'image/png', file }, { category: 'recipes', fetchImpl })
    expect(r).toEqual({ key: 'recipes/k.png', url: '/api/uploads/recipes/k.png' })
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://tuis.example.com/api/uploads')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer abc')
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined()
    const form = init.body as FormData
    expect(form.get('category')).toBe('recipes')
    expect((form.get('file') as File).name).toBe('cake.png')
  })

  it('reads a blob address into the form on the web', async () => {
    const fetchImpl = vi.fn(async (url: string) => (url.startsWith('blob:') ? new Response(new Blob(['x'], { type: 'image/jpeg' })) : json(200, { key: 'general/k.jpg', url: '/api/uploads/general/k.jpg' })))
    const r = await uploadFile(server, { uri: 'blob:http://localhost/1', type: 'image/jpeg' }, { fetchImpl: fetchImpl as unknown as typeof fetch })
    expect(r.key).toBe('general/k.jpg')
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('refuses a file type that the server does not accept', async () => {
    await expect(uploadFile(server, { uri: 'file:///a.heic' }, { fetchImpl: vi.fn() })).rejects.toBeInstanceOf(ApiError)
  })

  it('shows the error of the server', async () => {
    const fetchImpl = vi.fn(async () => json(400, { error: 'File exceeds maximum size of 10MB' }))
    await expect(uploadFile(server, { uri: 'x.jpg', file: new Blob(['x']) }, { fetchImpl })).rejects.toThrow('File exceeds maximum size of 10MB')
  })

  it('reports a network failure', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(uploadFile(server, { uri: 'x.jpg', file: new Blob(['x']) }, { fetchImpl })).rejects.toThrow(/cannot connect/)
  })
})
