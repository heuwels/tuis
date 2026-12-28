import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/http'
import { knownCars, pickCar, rememberCars, rememberLastCar } from '@/lib/refuel/cars'
import { addFill, moveFill, queuedFills, removeFill, sendFills, type QueuedFill } from '@/lib/refuel/queue'
import { readFill, readOdometer, readPump } from '@/lib/refuel/read'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
})
beforeEach(() => store.clear())

describe('readOdometer', () => {
  it.each([
    [['ODO', '210512 km', 'TRIP A 482.3', '12:41'], 210020, 210512],
    [['210 512', 'km', '95 km/h'], 210020, 210512],
    [['210,512km'], 210020, 210512],
    [['21O512'], 210020, 210512],
    [['58810.4 km'], 58300, 58810],
    // The range and the clock are not the odometer.
    [['482 km', '09:41', '2026'], 210020, null],
    // Lower than the last fill: a wrong read.
    [['110512'], 210020, null],
    // A long time since the last fill: only with "km" or "ODO".
    [['230512 km'], 210020, 230512],
    [['230512'], 210020, null],
  ])('finds the odometer in %j after %i', (lines, last, expected) => {
    expect(readOdometer(lines, last)).toBe(expected)
  })

  it('needs one clear number when it does not know the last odometer', () => {
    expect(readOdometer(['ODO 58810 km', '99999'], null)).toBe(58810)
    expect(readOdometer(['58810', '12:30'], null)).toBe(58810)
    expect(readOdometer(['58810', '61234'], null)).toBeNull()
  })
})

describe('readPump', () => {
  it.each([
    // The display of a pump: cost, litres, cents per litre.
    [['85.89', '45.23', '189.9', 'UNLEADED 91'], 45.23, 85.89],
    [['THIS SALE $', '110.45', 'LITRES', '58.16', 'PRICE', '1.899'], 58.16, 110.45],
    // A receipt with other amounts.
    [['12/12/2026 14:05', 'ULP 91  45.23 L @ $1.899/L', 'Coffee $4.50', 'FUEL $85.89', 'TOTAL $90.39', 'GST $8.22'], 45.23, 85.89],
    // Only the units help.
    [['Volume 45.23 L', 'Price $1.799/L', 'Total $80.00'], 45.23, 80],
    [['CLOSED'], null, null],
    [['85.89', '45.23'], null, null],
  ])('reads %j', (lines, litres, costTotal) => {
    expect(readPump(lines)).toEqual({ litres, costTotal })
  })

  it('joins the two photos', () => {
    expect(readFill(['210512 km'], ['85.89', '45.23', '189.9'], 210020)).toEqual({ odometer: 210512, litres: 45.23, costTotal: 85.89 })
  })
})

const fill = (clientId: string, more: Partial<QueuedFill> = {}): QueuedFill => ({
  clientId,
  server: 'http://home',
  vehicleId: 1,
  vehicleName: 'Hilux',
  body: { date: '2026-12-22', odometer: 210512, litres: 45.23, costTotal: 85.89, station: null, isFullTank: true, notes: null },
  photos: [],
  error: null,
  ...more,
})
const deps = (post = vi.fn(async () => {})) => ({ server: 'http://home', upload: vi.fn(async (f: string): Promise<string | null> => `fuel/${f}`), reachable: vi.fn(async () => true), post, drop: vi.fn() })

describe('the queue', () => {
  it('sends a fill with its ID and its photos, then removes it', async () => {
    await addFill(fill('a', { photos: [{ file: '1.jpg' }, { file: '2.jpg' }] }))
    const d = deps()
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(1, expect.objectContaining({ clientId: 'a', litres: 45.23, photos: ['fuel/1.jpg', 'fuel/2.jpg'] }))
    expect(d.drop).toHaveBeenCalledTimes(2)
    expect(queuedFills()).toEqual([])
  })

  it('keeps every fill when the server does not answer, and stops', async () => {
    await addFill(fill('a', { photos: [{ file: '1.jpg' }] }))
    await addFill(fill('b'))
    const d = deps(vi.fn(async () => Promise.reject(new ApiError(0, 'No network'))))
    expect(await sendFills(d)).toBe(0)
    expect(d.post).toHaveBeenCalledTimes(1)
    expect(d.drop).not.toHaveBeenCalled()
    expect(queuedFills().map((f) => [f.clientId, f.error])).toEqual([['a', null], ['b', null]])
    // The next try does not send the photo again.
    const again = deps()
    expect(await sendFills(again)).toBe(2)
    expect(again.upload).not.toHaveBeenCalled()
    expect(again.post).toHaveBeenCalledWith(1, expect.objectContaining({ photos: ['fuel/1.jpg'] }))
  })

  it('keeps a fill that the server refuses, and sends the others', async () => {
    await addFill(fill('a', { vehicleId: 9 }))
    await addFill(fill('b'))
    const d = deps(vi.fn(async (...[id]: unknown[]) => (id === 9 ? Promise.reject(new ApiError(404, 'Vehicle not found')) : undefined)))
    expect(await sendFills(d)).toBe(1)
    expect(queuedFills().map((f) => [f.clientId, f.error])).toEqual([['a', 'Vehicle not found']])
    await removeFill('a')
    expect(queuedFills()).toEqual([])
  })

  it('sends a fill without a photo that is gone', async () => {
    await addFill(fill('a', { photos: [{ file: 'gone.jpg' }, { file: '2.jpg' }] }))
    const d = deps()
    d.upload.mockImplementation(async (f) => (f === 'gone.jpg' ? null : 'fuel/2.jpg'))
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(1, expect.objectContaining({ photos: ['fuel/2.jpg'] }))
  })

  it('does not let a photo that always fails stop the fill', async () => {
    await addFill(fill('a', { photos: [{ file: 'bad.jpg' }, { file: '2.jpg' }] }))
    const d = deps()
    d.upload.mockImplementation(async (f) => (f === 'bad.jpg' ? Promise.reject(new ApiError(0, 'No answer')) : `fuel/${f}`))
    expect(await sendFills(d)).toBe(0)
    expect(await sendFills(d)).toBe(0)
    expect(d.post).not.toHaveBeenCalled()
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(1, expect.objectContaining({ litres: 45.23, photos: ['fuel/2.jpg'] }))
  })

  it('keeps the photos for as long as the server is out of reach', async () => {
    await addFill(fill('a', { photos: [{ file: '1.jpg' }] }))
    const off = { ...deps(), upload: vi.fn(async () => Promise.reject(new ApiError(0, 'No network'))), reachable: vi.fn(async () => false) }
    for (let i = 0; i < 5; i++) expect(await sendFills(off)).toBe(0)
    const d = deps()
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(1, expect.objectContaining({ photos: ['fuel/1.jpg'] }))
  })

  it('sends a fill without a photo that the server refuses, but not when the device is not paired', async () => {
    await addFill(fill('a', { photos: [{ file: '1.jpg' }] }))
    const d = deps()
    d.upload.mockRejectedValueOnce(new ApiError(401, 'Pair the device again.'))
    expect(await sendFills(d)).toBe(0)
    expect(queuedFills()[0].error).toBe('Pair the device again.')
    d.upload.mockRejectedValueOnce(new ApiError(413, 'The file is too large.'))
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(1, expect.objectContaining({ photos: [] }))
  })

  it('moves a fill to the new address of the server, and sends its photos again', async () => {
    await addFill(fill('a', { server: 'http://old', photos: [{ file: '1.jpg', key: 'fuel/old.jpg' }] }))
    await moveFill(queuedFills()[0], 'http://home', 7)
    const d = deps()
    expect(await sendFills(d)).toBe(1)
    expect(d.post).toHaveBeenCalledWith(7, expect.objectContaining({ clientId: 'a', photos: ['fuel/1.jpg'] }))
  })

  it('does not send the fills of a different server', async () => {
    await addFill(fill('a', { server: 'http://other' }))
    const d = deps()
    expect(await sendFills(d)).toBe(0)
    expect(d.post).not.toHaveBeenCalled()
    expect(queuedFills()).toHaveLength(1)
  })

  it('sends once for two calls at the same time, with a fill that comes in during the send', async () => {
    await addFill(fill('a'))
    const d = deps(vi.fn(async (...[, body]: unknown[]) => {
      if ((body as { clientId: string }).clientId === 'a') await addFill(fill('b'))
    }))
    expect(await Promise.all([sendFills(d), sendFills(d)])).toEqual([2, 2])
    expect(d.post).toHaveBeenCalledTimes(2)
    expect(queuedFills()).toEqual([])
  })
})

describe('the vehicles of this device', () => {
  const cars = [{ id: 1, name: 'Corolla', odometer: 100 }, { id: 2, name: 'Hilux', odometer: 200 }]

  it('keeps them for one server', () => {
    rememberCars('http://home', cars)
    expect(knownCars('http://home')).toEqual(cars)
    expect(knownCars('http://other')).toEqual([])
  })

  it('picks the vehicle of the link, then the last one, then the first one', () => {
    expect(pickCar(cars, null)?.id).toBe(1)
    rememberLastCar(2)
    expect(pickCar(cars, null)?.id).toBe(2)
    expect(pickCar(cars, 1)?.id).toBe(1)
    expect(pickCar(cars, 99)?.id).toBe(2)
    expect(pickCar([], 1)).toBeNull()
  })
})
