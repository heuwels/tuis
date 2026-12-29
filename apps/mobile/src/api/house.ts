// Appliances, vendors and quotes. The types follow the route handlers in
// src/app/api/households/[householdId]/{appliances,vendors,quotes} and
// src/app/api/quotes/budget of the Tuis server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import { useHouseholdId } from '@/lib/identity'
import type { FileInfo } from './files'
import type { Transport } from './http'
import type { CreatedBody, SuccessBody, Task } from './types'

// ---------------------------------------------------------------- Types

/** A row of the appliances table. */
export interface Appliance {
  id: number
  name: string
  location: string | null
  brand: string | null
  model: string | null
  purchaseDate: string | null // yyyy-MM-dd
  warrantyExpiry: string | null // yyyy-MM-dd
  manualUrl: string | null
  warrantyDocUrl: string | null
  householdId: number | null
  notes: string | null
  /** The place on the site plan: a feature of a site. */
  siteId: number | null
  featureKey: string | null
  createdAt: string | null
  updatedAt: string | null
}

/** A completion of a chore that is linked to the appliance. */
export interface ServiceHistoryItem {
  id: number
  taskId: number
  taskName: string
  completedAt: string
  vendorId: number | null
  cost: string | null
}

/** GET /api/households/:hid/appliances/:id */
export interface ApplianceWithDetails extends Appliance {
  tasks: Task[]
  serviceHistory: ServiceHistoryItem[]
  /** The documents. An older server does not send them. */
  files?: FileInfo[]
}

export interface ApplianceWriteRequest {
  name: string
  location: string | null
  brand: string | null
  model: string | null
  purchaseDate: string | null
  warrantyExpiry: string | null
  manualUrl: string | null
  warrantyDocUrl: string | null
  notes: string | null
  /** Leave the place out to keep it as it is. */
  siteId?: number | null
  featureKey?: string | null
}

/** A row of the vendors table. */
export interface Vendor {
  id: number
  name: string
  category: string | null
  phone: string | null
  email: string | null
  website: string | null
  notes: string | null
  rating: number | null // 1 to 5
  householdId: number | null
  createdAt: string | null
  updatedAt: string | null
}

/** A completion of a chore that the vendor did. */
export interface JobHistoryItem {
  id: number
  taskId: number
  taskName: string
  completedAt: string
  cost: string | null
}

/** GET /api/households/:hid/vendors/:id */
export interface VendorWithDetails extends Vendor {
  jobHistory: JobHistoryItem[]
}

export interface VendorWriteRequest {
  name: string
  category: string | null
  phone: string | null
  email: string | null
  website: string | null
  notes: string | null
  rating: number | null
}

export type QuoteStatus = 'pending' | 'accepted' | 'rejected' | 'archived'

/** A quote with the name and category of its vendor (a left join). */
export interface Quote {
  id: number
  vendorId: number | null
  description: string
  total: number
  labour: number | null
  materials: number | null
  other: number | null
  status: QuoteStatus | string
  receivedDate: string | null
  notes: string | null
  createdAt: string | null
  updatedAt: string | null
  vendorName: string | null
  vendorCategory: string | null
}

export interface QuoteWriteRequest {
  description: string
  vendorId: number | null
  total: number
  /** Leave a part out on a new quote. Send null to clear a part of a quote. */
  labour?: number | null
  materials?: number | null
  other?: number | null
  status: QuoteStatus
  receivedDate: string | null
  notes: string | null
}

/** GET /api/quotes/budget. "found" is false when the server has no Actual Budget link. */
export interface QuoteBudget {
  found: boolean
  budgeted: number
  spent: number
  remaining: number
  categoryName: string | null
}

// ---------------------------------------------------------------- Endpoints

const query = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter(([, v]) => v) as [string, string][]
  return entries.length ? `?${entries.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}` : ''
}

export function houseApi(t: Transport) {
  const base = (hid: number) => `/api/households/${hid}`
  return {
    appliances: {
      list: (hid: number, filter: { search?: string; location?: string } = {}) => t<Appliance[]>('GET', `${base(hid)}/appliances${query(filter)}`),
      get: (hid: number, id: number) => t<ApplianceWithDetails>('GET', `${base(hid)}/appliances/${id}`),
      create: (hid: number, body: ApplianceWriteRequest) => t<CreatedBody>('POST', `${base(hid)}/appliances`, body),
      update: (hid: number, id: number, body: ApplianceWriteRequest) => t<SuccessBody>('PUT', `${base(hid)}/appliances/${id}`, body),
      remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/appliances/${id}`),
    },
    vendors: {
      list: (hid: number, filter: { search?: string; category?: string } = {}) => t<Vendor[]>('GET', `${base(hid)}/vendors${query(filter)}`),
      get: (hid: number, id: number) => t<VendorWithDetails>('GET', `${base(hid)}/vendors/${id}`),
      create: (hid: number, body: VendorWriteRequest) => t<CreatedBody>('POST', `${base(hid)}/vendors`, body),
      update: (hid: number, id: number, body: VendorWriteRequest) => t<SuccessBody>('PUT', `${base(hid)}/vendors/${id}`, body),
      remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/vendors/${id}`),
    },
    quotes: {
      list: (hid: number, filter: { status?: string } = {}) => t<Quote[]>('GET', `${base(hid)}/quotes${query(filter)}`),
      get: (hid: number, id: number) => t<Quote>('GET', `${base(hid)}/quotes/${id}`),
      create: (hid: number, body: QuoteWriteRequest) => t<CreatedBody>('POST', `${base(hid)}/quotes`, body),
      update: (hid: number, id: number, body: Partial<QuoteWriteRequest>) => t<SuccessBody>('PUT', `${base(hid)}/quotes/${id}`, body),
      remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${base(hid)}/quotes/${id}`),
      budget: () => t<QuoteBudget>('GET', '/api/quotes/budget'),
    },
  }
}

export type HouseApi = ReturnType<typeof houseApi>

function useHouseApi() {
  const t = useTransport()
  return useMemo(() => houseApi(t), [t])
}

export const houseKeys = {
  appliances: (hid: number) => ['appliances', hid, 'list'] as const,
  appliance: (hid: number, id: number) => ['appliances', hid, 'one', id] as const,
  vendors: (hid: number) => ['vendors', hid, 'list'] as const,
  vendor: (hid: number, id: number) => ['vendors', hid, 'one', id] as const,
  quotes: (hid: number) => ['quotes', hid, 'list'] as const,
  quote: (hid: number, id: number) => ['quotes', hid, 'one', id] as const,
  budget: ['quoteBudget'] as const,
}

function useInvalidate() {
  const client = useQueryClient()
  return (...prefixes: readonly unknown[][]) => Promise.all(prefixes.map((queryKey) => client.invalidateQueries({ queryKey })))
}

// The screens load the whole list once and filter it on the device, so the
// filter chips can show counts and the search answers at once.

// ---------------------------------------------------------------- Appliances

export function useAppliances() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.appliances(hid), queryFn: () => api.appliances.list(hid), enabled: !!hid })
}

export function useAppliance(id: number | undefined) {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.appliance(hid, id ?? 0), queryFn: () => api.appliances.get(hid, id!), enabled: !!hid && !!id })
}

export function useSaveAppliance() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: ApplianceWriteRequest }) =>
      id ? api.appliances.update(hid, id, body).then(() => ({ success: true as const, id })) : api.appliances.create(hid, body),
    onSettled: () => invalidate(['appliances']),
  })
}

export function useDeleteAppliance() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  // Deleting an appliance unlinks its chores.
  return useMutation({ mutationFn: (id: number) => api.appliances.remove(hid, id), onSettled: () => invalidate(['appliances'], ['tasks']) })
}

// ---------------------------------------------------------------- Vendors

export function useVendors() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.vendors(hid), queryFn: () => api.vendors.list(hid), enabled: !!hid })
}

export function useVendor(id: number | undefined) {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.vendor(hid, id ?? 0), queryFn: () => api.vendors.get(hid, id!), enabled: !!hid && !!id })
}

export function useSaveVendor() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: VendorWriteRequest }) =>
      id ? api.vendors.update(hid, id, body).then(() => ({ success: true as const, id })) : api.vendors.create(hid, body),
    // Quotes show the name of the vendor.
    onSettled: () => invalidate(['vendors'], ['quotes']),
  })
}

export function useDeleteVendor() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (id: number) => api.vendors.remove(hid, id), onSettled: () => invalidate(['vendors'], ['quotes'], ['appliances']) })
}

// ---------------------------------------------------------------- Quotes

export function useQuotes() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.quotes(hid), queryFn: () => api.quotes.list(hid), enabled: !!hid })
}

export function useQuote(id: number | undefined) {
  const api = useHouseApi()
  const hid = useHouseholdId()
  return useQuery({ queryKey: houseKeys.quote(hid, id ?? 0), queryFn: () => api.quotes.get(hid, id!), enabled: !!hid && !!id })
}

export function useQuoteBudget() {
  const api = useHouseApi()
  // The budget comes from Actual Budget. Without it the screen shows no budget card.
  return useQuery({ queryKey: houseKeys.budget, queryFn: api.quotes.budget, retry: false, staleTime: 5 * 60_000 })
}

export function useSaveQuote() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: QuoteWriteRequest }) =>
      id ? api.quotes.update(hid, id, body).then(() => ({ success: true as const, id })) : api.quotes.create(hid, body).then((r) => ({ ...r, id: Number(r.id) })),
    onSettled: () => invalidate(['quotes']),
  })
}

/** Change the status of a quote at once, and put it back if the server refuses. */
export function useSetQuoteStatus() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: number; status: QuoteStatus }) => api.quotes.update(hid, id, { status }),
    onMutate: async ({ id, status }) => {
      await client.cancelQueries({ queryKey: ['quotes', hid] })
      const list = client.getQueryData<Quote[]>(houseKeys.quotes(hid))
      const one = client.getQueryData<Quote>(houseKeys.quote(hid, id))
      client.setQueryData<Quote[]>(houseKeys.quotes(hid), (qs) => qs?.map((q) => (q.id === id ? { ...q, status } : q)))
      client.setQueryData<Quote>(houseKeys.quote(hid, id), (q) => (q ? { ...q, status } : q))
      return { list, one }
    },
    onError: (_e, { id }, context) => {
      if (context?.list) client.setQueryData(houseKeys.quotes(hid), context.list)
      if (context?.one) client.setQueryData(houseKeys.quote(hid, id), context.one)
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['quotes', hid] }),
  })
}

export function useDeleteQuote() {
  const api = useHouseApi()
  const hid = useHouseholdId()
  const invalidate = useInvalidate()
  return useMutation({ mutationFn: (id: number) => api.quotes.remove(hid, id), onSettled: () => invalidate(['quotes']) })
}
