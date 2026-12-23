// Vehicles: the types, the endpoints and the TanStack Query hooks.
// The shapes come from src/app/api/vehicles/** and src/lib/db/schema.ts on the server.
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import type { Transport } from './http'
import type { CreatedBody, SuccessBody } from './types'

// ---------------------------------------------------------------- Types

/** A row of the vehicles table. */
export interface Vehicle {
  id: number
  name: string
  make: string | null
  model: string | null
  year: number | null
  colour: string | null
  regoNumber: string | null
  regoState: string | null
  vin: string | null
  purchaseDate: string | null
  purchasePrice: number | null
  currentOdometer: number | null
  imageUrl: string | null
  regoExpiry: string | null
  insuranceProvider: string | null
  insuranceExpiry: string | null
  /** The recurring costs that hold the rego and insurance dates. A server before them leaves these out. */
  regoCostId?: number | null
  insuranceCostId?: number | null
  warrantyExpiryDate: string | null
  warrantyExpiryKm: number | null
  notes: string | null
  /** The place on the site plan: a feature of a site. */
  siteId: number | null
  featureKey: string | null
  createdAt: string | null
  updatedAt: string | null
}

/** A row of vehicle_services with the vendor name (left join). */
export interface VehicleService {
  id: number
  vehicleId: number
  date: string
  odometer: number | null
  vendorId: number | null
  cost: number | null
  description: string
  serviceType: string | null
  receiptUrl: string | null
  isDiy: number | null
  notes: string | null
  createdAt: string | null
  vendorName: string | null
}

/** A row of fuel_logs. isFullTank is 1 or 0. */
export interface FuelLog {
  id: number
  vehicleId: number
  date: string
  odometer: number
  litres: number
  costTotal: number
  costPerLitre: number | null
  station: string | null
  isFullTank: number | null
  notes: string | null
  /** The upload keys of the photos of the dash and the pump. */
  photos: string[] | null
  /** The ID that the app gave to the fill. */
  clientId: string | null
  createdAt: string | null
}

/** GET /api/vehicles/:id */
export interface VehicleWithDetails extends Vehicle {
  services: VehicleService[]
  fuelLogs: FuelLog[]
}

/** The body of POST /api/vehicles and PUT /api/vehicles/:id. Leave the place out to keep it as it is. */
export type VehicleWriteRequest = Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt' | 'regoCostId' | 'insuranceCostId' | 'imageUrl' | 'siteId' | 'featureKey'> & { imageUrl?: string | null; siteId?: number | null; featureKey?: string | null }

export interface FuelWriteRequest {
  date: string
  odometer: number
  litres: number
  costTotal: number
  costPerLitre?: number | null
  station: string | null
  isFullTank: boolean
  notes: string | null
  photos?: string[]
  /** The server saves each ID one time. */
  clientId?: string
}

export interface ServiceWriteRequest {
  date: string
  description: string
  serviceType: string | null
  odometer: number | null
  cost: number | null
  vendorId: number | null
  isDiy: boolean
  notes: string | null
}

/** GET /api/vehicles/:id/costs */
export interface VehicleCostSummary {
  totalFuelCost: number
  totalServiceCost: number
  totalCost: number
  totalFuelLitres: number
  totalKmTracked: number
  costPerKm: number | null
  avgFuelConsumption: number | null
}

export interface FuelMonth {
  /** yyyy-MM */
  month: string
  avgPricePerLitre: number | null
  distanceKm: number | null
  /** L/100 km */
  fuelEconomy: number | null
  totalSpend: number
  litres: number
}

export interface FuelKeyMetrics {
  rolling3MonthPrice: number | null
  allTimePrice: number | null
  avgMonthlyDistance: number | null
  recentCostPerKm: number | null
  priorCostPerKm: number | null
}

export interface FuelSpendBreakdown {
  currentMonth: string
  previousMonth: string
  currentSpend: number
  previousSpend: number
  spendDelta: number
  priceEffect: number
  volumeEffect: number
}

/** GET /api/vehicles/:id/fuel-analytics */
export interface FuelAnalytics {
  monthlyData: FuelMonth[]
  keyMetrics: FuelKeyMetrics | null
  spendBreakdown: FuelSpendBreakdown | null
}

/** The fields of a vendor that the service form uses (GET /api/households/:id/vendors). */
export interface VendorOption {
  id: number
  name: string
  category: string | null
}

export const SERVICE_TYPES = ['Scheduled Service', 'Repair', 'Tyres', 'Brakes', 'Battery', 'Inspection', 'Other'] as const
export const AU_STATES = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'] as const

// ---------------------------------------------------------------- Endpoints

export function vehiclesApi(t: Transport) {
  return {
    list: (search?: string) => t<Vehicle[]>('GET', `/api/vehicles${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    get: (id: number) => t<VehicleWithDetails>('GET', `/api/vehicles/${id}`),
    create: (body: VehicleWriteRequest) => t<CreatedBody>('POST', '/api/vehicles', body),
    update: (id: number, body: VehicleWriteRequest) => t<SuccessBody>('PUT', `/api/vehicles/${id}`, body),
    remove: (id: number) => t<SuccessBody>('DELETE', `/api/vehicles/${id}`),
    addFuel: (id: number, body: FuelWriteRequest) => t<CreatedBody>('POST', `/api/vehicles/${id}/fuel`, body),
    removeFuel: (id: number, fuelId: number) => t<SuccessBody>('DELETE', `/api/vehicles/${id}/fuel/${fuelId}`),
    addService: (id: number, body: ServiceWriteRequest) => t<CreatedBody>('POST', `/api/vehicles/${id}/services`, body),
    costs: (id: number) => t<VehicleCostSummary>('GET', `/api/vehicles/${id}/costs`),
    analytics: (id: number) => t<FuelAnalytics>('GET', `/api/vehicles/${id}/fuel-analytics`),
    vendors: (hid: number) => t<VendorOption[]>('GET', `/api/households/${hid}/vendors`),
  }
}

export type VehiclesApi = ReturnType<typeof vehiclesApi>

function useVehiclesApi(): VehiclesApi {
  const t = useTransport()
  return useMemo(() => vehiclesApi(t), [t])
}

export const vehicleKeys = {
  all: ['vehicles'] as const,
  list: (search: string) => ['vehicles', 'list', search] as const,
  one: (id: number) => ['vehicles', 'one', id] as const,
  costs: (id: number) => ['vehicles', 'costs', id] as const,
  analytics: (id: number) => ['vehicles', 'analytics', id] as const,
  vendors: (hid: number) => ['vendors', 'household', hid] as const,
}

// ---------------------------------------------------------------- Hooks

export function useVehicles(search: string) {
  const api = useVehiclesApi()
  const value = search.trim()
  return useQuery({ queryKey: vehicleKeys.list(value), queryFn: () => api.list(value || undefined), placeholderData: (previous) => previous })
}

export function useVehicle(id: number | undefined) {
  const api = useVehiclesApi()
  return useQuery({ queryKey: vehicleKeys.one(id ?? 0), queryFn: () => api.get(id!), enabled: !!id })
}

export function useVehicleCosts(id: number) {
  const api = useVehiclesApi()
  return useQuery({ queryKey: vehicleKeys.costs(id), queryFn: () => api.costs(id) })
}

export function useFuelAnalytics(id: number) {
  const api = useVehiclesApi()
  return useQuery({ queryKey: vehicleKeys.analytics(id), queryFn: () => api.analytics(id) })
}

/** The fuel figures of each vehicle, for Stats. */
export function useFuelAnalyticsOf(ids: number[]) {
  const api = useVehiclesApi()
  return useQueries({ queries: ids.map((id) => ({ queryKey: vehicleKeys.analytics(id), queryFn: () => api.analytics(id) })) })
}

export function useVehicleVendors(hid: number, enabled: boolean) {
  const api = useVehiclesApi()
  return useQuery({ queryKey: vehicleKeys.vendors(hid), queryFn: () => api.vendors(hid), enabled: enabled && hid > 0, retry: false })
}

function useInvalidateVehicles() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: vehicleKeys.all })
}

export function useSaveVehicle() {
  const api = useVehiclesApi()
  const invalidate = useInvalidateVehicles()
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: VehicleWriteRequest }) =>
      id ? api.update(id, body).then(() => ({ success: true as const, id })) : api.create(body),
    onSettled: invalidate,
  })
}

export function useDeleteVehicle() {
  const api = useVehiclesApi()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => api.remove(id),
    onSuccess: (_, id) => {
      client.setQueriesData<Vehicle[]>({ queryKey: ['vehicles', 'list'] }, (list) => list?.filter((v) => v.id !== id))
      client.removeQueries({ queryKey: vehicleKeys.one(id) })
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['vehicles', 'list'] }),
  })
}

export function useAddFuel(vehicleId: number) {
  const api = useVehiclesApi()
  const invalidate = useInvalidateVehicles()
  return useMutation({ mutationFn: (body: FuelWriteRequest) => api.addFuel(vehicleId, body), onSettled: invalidate })
}

/** Delete a fuel entry. The entry goes from the list at once and comes back if the server refuses. */
export function useDeleteFuel(vehicleId: number) {
  const api = useVehiclesApi()
  const client = useQueryClient()
  const invalidate = useInvalidateVehicles()
  return useMutation({
    mutationFn: (fuelId: number) => api.removeFuel(vehicleId, fuelId),
    onMutate: async (fuelId) => {
      const key = vehicleKeys.one(vehicleId)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<VehicleWithDetails>(key)
      client.setQueryData<VehicleWithDetails>(key, (v) => (v ? { ...v, fuelLogs: v.fuelLogs.filter((l) => l.id !== fuelId) } : v))
      return { previous }
    },
    onError: (_e, _id, context) => {
      if (context?.previous) client.setQueryData(vehicleKeys.one(vehicleId), context.previous)
    },
    onSettled: invalidate,
  })
}

export function useAddService(vehicleId: number) {
  const api = useVehiclesApi()
  const invalidate = useInvalidateVehicles()
  return useMutation({ mutationFn: (body: ServiceWriteRequest) => api.addService(vehicleId, body), onSettled: invalidate })
}
