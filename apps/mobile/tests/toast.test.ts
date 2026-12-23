import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { getToast, hideToast, onToast, showToast, TOAST_MS } from '@/lib/toast'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  hideToast()
  vi.useRealTimers()
})

it('shows a toast, then takes it away', () => {
  const listener = vi.fn()
  const stop = onToast(listener)
  showToast('Snoozed')
  expect(getToast()?.message).toBe('Snoozed')
  vi.advanceTimersByTime(TOAST_MS)
  expect(getToast()).toBeNull()
  expect(listener).toHaveBeenCalledTimes(2)
  stop()
})

it('gives a new toast its full time', () => {
  showToast('One')
  vi.advanceTimersByTime(TOAST_MS - 1)
  showToast('Two')
  vi.advanceTimersByTime(TOAST_MS - 1)
  expect(getToast()?.message).toBe('Two')
  vi.advanceTimersByTime(1)
  expect(getToast()).toBeNull()
})
