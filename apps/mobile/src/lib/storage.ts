// Storage on the web: localStorage. The keys start with "tuis:".
// The token is not secret from the person who uses the browser, so
// localStorage is acceptable here.

export const storageReady = (): Promise<void> => Promise.resolve()

export function getItem(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null
  } catch {
    return null
  }
}

export function setItem(key: string, value: string | null): void {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key)
    else globalThis.localStorage?.setItem(key, value)
  } catch {
    // The app works without storage.
  }
}

export const getSecret = async (key: string): Promise<string | null> => getItem(key)
export const setSecret = async (key: string, value: string | null): Promise<void> => setItem(key, value)

/** Save a value that must not be lost. It throws if the browser cannot save it. */
export const saveItem = async (key: string, value: string): Promise<void> => globalThis.localStorage.setItem(key, value)
