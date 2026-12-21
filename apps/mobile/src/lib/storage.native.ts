// Storage on iOS and Android. Settings go in AsyncStorage, and the app loads
// every "tuis:" key into memory before the first screen, so reads are
// synchronous. The device token goes in the keychain (expo-secure-store).
import AsyncStorage from '@react-native-async-storage/async-storage'
import * as SecureStore from 'expo-secure-store'

const memory = new Map<string, string>()
let loading: Promise<void> | undefined

export function storageReady(): Promise<void> {
  loading ??= (async () => {
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('tuis:'))
      for (const [key, value] of await AsyncStorage.multiGet(keys)) if (value !== null) memory.set(key, value)
    } catch {
      // Start with no saved settings.
    }
  })()
  return loading
}

export const getItem = (key: string): string | null => memory.get(key) ?? null

export function setItem(key: string, value: string | null): void {
  if (value === null) {
    memory.delete(key)
    AsyncStorage.removeItem(key).catch(() => {})
  } else {
    memory.set(key, value)
    AsyncStorage.setItem(key, value).catch(() => {})
  }
}

// SecureStore keys allow only letters, digits, ".", "-" and "_".
const secureKey = (key: string) => key.replace(/[^\w.-]/g, '_')

export async function getSecret(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(secureKey(key))
  } catch {
    return null
  }
}

export async function setSecret(key: string, value: string | null): Promise<void> {
  if (value === null) await SecureStore.deleteItemAsync(secureKey(key)).catch(() => {})
  else await SecureStore.setItemAsync(secureKey(key), value)
}

/** Save a value that must not be lost. It resolves after the device wrote it, and throws if it cannot. */
export async function saveItem(key: string, value: string): Promise<void> {
  await AsyncStorage.setItem(key, value)
  memory.set(key, value)
}
