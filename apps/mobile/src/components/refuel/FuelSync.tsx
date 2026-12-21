import { useFuelSync } from '@/lib/refuel/useRefuel'

/** Sends the fill-ups that wait on this device. It shows nothing. */
export function FuelSync() {
  useFuelSync()
  return null
}
