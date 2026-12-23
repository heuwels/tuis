// One short message at the bottom of the screen, with an action such as Undo.
// Any code can show it. ToastHost draws it.

export interface Toast {
  id: number
  message: string
  action?: { label: string; run: () => void }
}

export const TOAST_MS = 7000

let current: Toast | null = null
let count = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(next: Toast | null) {
  clearTimeout(timer)
  current = next
  listeners.forEach((listener) => listener())
}

/** Show a toast. It replaces the one before it and goes away by itself. */
export function showToast(message: string, action?: Toast['action']) {
  set({ id: ++count, message, action })
  timer = setTimeout(() => set(null), TOAST_MS)
}

export const hideToast = () => set(null)
export const getToast = () => current

export function onToast(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
