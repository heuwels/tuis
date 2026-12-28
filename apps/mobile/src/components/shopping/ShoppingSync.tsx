import { useShoppingSync } from '@/lib/offline/useShopping'

/** Sends the shopping changes that wait on this device. It shows nothing. */
export function ShoppingSync() {
  useShoppingSync()
  return null
}
