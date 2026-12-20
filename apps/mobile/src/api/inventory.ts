// Inventory: the things in the house and where they are. The types follow
// src/lib/inventory.ts of the Tuis server and the routes in
// src/app/api/households/[householdId]/inventory.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import { useHouseholdId } from '@/lib/identity'
import type { Transport } from './http'
import type { SuccessBody } from './types'

export interface InventoryItem {
  id: number
  householdId: number
  name: string
  category: string | null
  quantity: number | null
  unit: string | null
  siteId: number | null
  featureKey: string | null
  /** Where in the feature, for example "Shelf 2". */
  spot: string | null
  notes: string | null
  /** The name of the feature, from the site plan. */
  place: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface InventoryFields {
  name?: string
  category?: string | null
  quantity?: number | null
  unit?: string | null
  siteId?: number | null
  featureKey?: string | null
  spot?: string | null
  notes?: string | null
}

export function inventoryApi(t: Transport) {
  const base = (hid: number) => `/api/households/${hid}/inventory`
  return {
    list: (hid: number) => t<InventoryItem[]>('GET', base(hid)),
    create: (hid: number, body: InventoryFields & { name: string }) => t<InventoryItem>('POST', base(hid), body),
    update: (hid: number, id: number, body: InventoryFields) => t<InventoryItem>('PATCH', `${base(hid)}/${id}`, body),
    remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/${id}`),
  }
}

function useInventoryApi() {
  const t = useTransport()
  return useMemo(() => inventoryApi(t), [t])
}

export const inventoryKeys = { list: (hid: number) => ['inventory', hid] as const }

export function useInventory() {
  const api = useInventoryApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: inventoryKeys.list(hid), queryFn: () => api.list(hid), enabled: !!hid })
}

function useInventoryMutation<V, R>(fn: (api: ReturnType<typeof inventoryApi>, hid: number, vars: V) => Promise<R>) {
  const api = useInventoryApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({ mutationFn: (vars: V) => fn(api, hid, vars), onSettled: () => client.invalidateQueries({ queryKey: inventoryKeys.list(hid) }) })
}

export const useAddInventory = () => useInventoryMutation((api, hid, body: InventoryFields & { name: string }) => api.create(hid, body))
export const useUpdateInventory = () => useInventoryMutation((api, hid, { id, body }: { id: number; body: InventoryFields }) => api.update(hid, id, body))
export const useRemoveInventory = () => useInventoryMutation((api, hid, id: number) => api.remove(hid, id))
