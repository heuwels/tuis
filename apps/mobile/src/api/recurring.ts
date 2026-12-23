import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import type { CostFigures, CostKind, Outcome, PeriodUnit, PriceEntry } from '@/lib/recurring'
import { financeKeys } from './finance'
import type { Transport } from './http'
import type { CreatedBody, SuccessBody } from './types'

// Recurring costs: insurance, bills, subscriptions and memberships.
// Every route is under /api/households/:householdId/finance/recurring.
//
// GET    /                    RecurringCost[] (by due date, the stopped ones too)
// POST   /                    CostInput + { amount, since? } 201 CreatedBody | 400
// GET    /:id                 RecurringCost | 404 "Recurring cost not found"
// PUT    /:id                 partial CostInput, or { endedOn }. 200 | 400 | 404
// DELETE /:id                 200 | 404. It deletes the prices too.
// POST   /:id/prices          PriceInput 201 { id, nextDue }. With renew, the due date moves on.
// PUT    /:id/prices/:pid     partial PriceInput. 200 | 400 | 404 "Price not found"
// DELETE /:id/prices/:pid     200 | 404

export interface CostInput {
  name: string
  kind: CostKind
  provider: string | null
  everyCount: number
  everyUnit: PeriodUnit
  nextDue: string
  autoRenews: boolean
  isEstimate: boolean
  remindDays: number | null
  userId: number | null
  vehicleId: number | null
  propertyId: number | null
  isRego: boolean
  url: string | null
  notes: string | null
}

export interface RecurringCost extends CostInput, CostFigures {
  id: number
  householdId: number
  endedOn: string | null
  createdAt: string | null
  updatedAt: string | null
  /** Newest first. */
  prices: PriceEntry[]
}

export interface PriceInput {
  date: string
  amount: number
  provider: string | null
  outcome: Outcome | null
  notes: string | null
  renew?: boolean
}

export function recurringApi(t: Transport) {
  const r = (hid: number) => `/api/households/${hid}/finance/recurring`
  return {
    list: (hid: number) => t<RecurringCost[]>('GET', r(hid)),
    create: (hid: number, body: CostInput & { amount: number }) => t<CreatedBody>('POST', r(hid), body),
    update: (hid: number, id: number, body: Partial<CostInput> & { endedOn?: string | null }) => t<SuccessBody>('PUT', `${r(hid)}/${id}`, body),
    remove: (hid: number, id: number) => t<SuccessBody>('DELETE', `${r(hid)}/${id}`),
    addPrice: (hid: number, id: number, body: PriceInput) => t<CreatedBody & { nextDue: string }>('POST', `${r(hid)}/${id}/prices`, body),
    removePrice: (hid: number, id: number, priceId: number) => t<SuccessBody>('DELETE', `${r(hid)}/${id}/prices/${priceId}`),
  }
}

function useRecurringApi() {
  const t = useTransport()
  return useMemo(() => recurringApi(t), [t])
}

const listKey = (hid: number) => [...financeKeys.all(hid), 'recurring'] as const

export function useRecurringCosts(hid: number) {
  const api = useRecurringApi()
  return useQuery({ queryKey: listKey(hid), queryFn: () => api.list(hid), enabled: !!hid })
}

/** The vehicles show the dates of their costs, so a change refreshes them too. */
function useInvalidateCosts(hid: number) {
  const client = useQueryClient()
  return () => Promise.all([client.invalidateQueries({ queryKey: financeKeys.all(hid) }), client.invalidateQueries({ queryKey: ['vehicles'] })])
}

export function useSaveCost(hid: number) {
  const api = useRecurringApi()
  return useMutation({
    mutationFn: async ({ id, body, amount }: { id?: number; body: CostInput; amount: number }) => {
      if (!id) return (await api.create(hid, { ...body, amount })).id
      await api.update(hid, id, body)
      return id
    },
    onSettled: useInvalidateCosts(hid),
  })
}

/** Stop a cost on a date, or start it again with null. */
export function useEndCost(hid: number) {
  const api = useRecurringApi()
  return useMutation({ mutationFn: ({ id, endedOn }: { id: number; endedOn: string | null }) => api.update(hid, id, { endedOn }), onSettled: useInvalidateCosts(hid) })
}

export function useRemoveCost(hid: number) {
  const api = useRecurringApi()
  return useMutation({ mutationFn: (id: number) => api.remove(hid, id), onSettled: useInvalidateCosts(hid) })
}

export function useAddPrice(hid: number, id: number) {
  const api = useRecurringApi()
  return useMutation({ mutationFn: (body: PriceInput) => api.addPrice(hid, id, body), onSettled: useInvalidateCosts(hid) })
}

export function useRemovePrice(hid: number, id: number) {
  const api = useRecurringApi()
  return useMutation({ mutationFn: (priceId: number) => api.removePrice(hid, id, priceId), onSettled: useInvalidateCosts(hid) })
}
