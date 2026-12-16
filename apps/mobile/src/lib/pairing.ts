import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { fetchServerInfo, normaliseServer, pairDevice } from '@/api/http'
import type { Connection } from './connection'

export function deviceName(): string {
  const name = Constants.deviceName
  if (name) return name.slice(0, 60)
  if (Platform.OS === 'web') return 'Web browser'
  return Platform.OS === 'ios' ? 'iPhone or iPad' : 'Android device'
}

/** Check the server, then ask it for a device token. */
export async function pairWithServer(address: string, credentials: { code?: string; password?: string }): Promise<Connection> {
  const server = normaliseServer(address)
  await fetchServerInfo(server)
  const token = await pairDevice(server, { deviceName: deviceName(), ...credentials })
  return { mode: 'server', server, token }
}
