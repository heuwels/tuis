import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTransport } from '@/lib/connection'
import type { Transport } from './http'
import type { CreatedBody, SuccessBody } from './types'

// Finance: properties, mortgage payments, rates, valuations, rental income and
// household expenses. Every route is under /api/households/:householdId/finance.
// The shapes come from src/app/api/households/[householdId]/finance/** and the
// tables in src/lib/db/schema.ts of the server.
//
// GET    /properties                         Property[] (newest first)
// POST   /properties                         { address, purchasePrice, purchaseDate, loanAmountOriginal, loanTermYears?, lender?, notes? }
//                                            201 CreatedBody | 400 "Address, purchasePrice, purchaseDate, and loanAmountOriginal are required"
// GET    /properties/:id                     Property | 404 "Property not found"
// PUT    /properties/:id                     partial Property. 200 SuccessBody | 404
// DELETE /properties/:id                     200 SuccessBody | 404
// GET    /properties/:id/equity              EquitySummary | 404
// GET    /properties/:id/payments[?from&to]  MortgagePayment[] (date desc)
// POST   /properties/:id/payments            { date, paymentAmount, interestAmount, principalAmount, notes? } 201 | 400
// PUT    /properties/:id/payments/:pid       partial. 200 | 404 "Payment not found"
// DELETE /properties/:id/payments/:pid       200 | 404
// GET    /properties/:id/rates               MortgageRate[] (effectiveDate desc)
// POST   /properties/:id/rates               { effectiveDate, annualRate (decimal, 0.0599), notes? } 201 | 400
// GET    /properties/:id/valuations          PropertyValuation[] (date desc)
// POST   /properties/:id/valuations          { date, estimatedValue, source?, notes? } 201 | 400
// PUT    /properties/:id/valuations/:vid     200 | 404 "Valuation not found"
// DELETE /properties/:id/valuations/:vid     200 | 404
// GET    /properties/:id/income[?category&from&to]  PropertyIncome[] (date desc)
// POST   /properties/:id/income              { date, amount, category, description?, tenant?, notes? } 201 | 400
// PUT    /properties/:id/income/:iid         200 | 404 "Income not found"
// DELETE /properties/:id/income/:iid         200 | 404
// GET    /expenses[?category&from&to]        HouseholdExpense[] (date desc, with vendorName)
// POST   /expenses                           { date, category, description, amount (> 0), vendorId?, notes? } 201 | 400
// GET    /expenses/:id                       HouseholdExpense | 404 "Expense not found"
// PUT    /expenses/:id                       200 | 404
// DELETE /expenses/:id                       200 | 404
// Each nested property route gives 404 "Property not found" when the property is in a different household.

export interface Property {
  id: number
  address: string
  purchasePrice: number
  purchaseDate: string
  loanAmountOriginal: number
  loanTermYears: number | null
  lender: string | null
  notes: string | null
  householdId: number | null
  createdAt: string | null
  updatedAt: string | null
}

export interface MortgagePayment {
  id: number
  propertyId: number
  date: string
  paymentAmount: number
  interestAmount: number
  principalAmount: number
  notes: string | null
  createdAt: string | null
}

export interface MortgageRate {
  id: number
  propertyId: number
  effectiveDate: string
  /** A decimal: 0.0599 is 5.99%. */
  annualRate: number
  notes: string | null
  createdAt: string | null
}

export interface PropertyValuation {
  id: number
  propertyId: number
  date: string
  estimatedValue: number
  source: string | null
  notes: string | null
  createdAt: string | null
}

export type IncomeCategory = 'rent' | 'bond' | 'other'
export const INCOME_CATEGORIES: IncomeCategory[] = ['rent', 'bond', 'other']

export interface PropertyIncome {
  id: number
  propertyId: number
  date: string
  amount: number
  category: string
  description: string | null
  tenant: string | null
  notes: string | null
  createdAt: string | null
  updatedAt: string | null
}

export interface HouseholdExpense {
  id: number
  date: string
  category: string
  description: string
  amount: number
  vendorId: number | null
  receiptUrl: string | null
  notes: string | null
  householdId: number | null
  createdAt: string | null
  updatedAt: string | null
  vendorName: string | null
}

export interface TimelineEntry {
  month: string
  estimatedValue: number
  cumulativePrincipal: number
  loanBalance: number
  equity: number
  income: number
  netCashflow: number
}

export interface EquitySummary {
  currentValue: number
  loanBalance: number
  totalEquity: number
  equityFromPrincipal: number
  equityFromAppreciation: number
  /** Loan to value ratio as a decimal, or null when the value is 0. */
  lvr: number | null
  currentRate: number | null
  totalIncome: number
  totalCosts: number
  netCashflow: number
  grossYield: number | null
  paymentSummary: { totalPaid: number; totalInterest: number; totalPrincipal: number; avgMonthlyPayment: number }
  monthlyTimeline: TimelineEntry[]
}

/** A vendor, as GET /api/households/:id/vendors sends it. The expense form uses the name only. */
export interface VendorOption {
  id: number
  name: string
  category: string | null
}

export interface PropertyInput {
  address: string
  purchasePrice: number
  purchaseDate: string
  loanAmountOriginal: number
  loanTermYears: number | null
  lender: string | null
  notes: string | null
}
export interface PaymentInput {
  date: string
  paymentAmount: number
  interestAmount: number
  principalAmount: number
  notes: string | null
}
export interface RateInput {
  effectiveDate: string
  annualRate: number
  notes: string | null
}
export interface ValuationInput {
  date: string
  estimatedValue: number
  source: string | null
  notes: string | null
}
export interface IncomeInput {
  date: string
  amount: number
  category: string
  description: string | null
  tenant: string | null
  notes: string | null
}
export interface ExpenseInput {
  date: string
  category: string
  description: string
  amount: number
  vendorId: number | null
  notes: string | null
}

/** The kinds of record that belong to a property and have the same routes. */
export type PropertyRecordKind = 'payments' | 'valuations' | 'income'

export function financeApi(t: Transport) {
  const f = (hid: number) => `/api/households/${hid}/finance`
  const p = (hid: number, id: number) => `${f(hid)}/properties/${id}`
  return {
    properties: (hid: number) => t<Property[]>('GET', `${f(hid)}/properties`),
    property: (hid: number, id: number) => t<Property>('GET', p(hid, id)),
    createProperty: (hid: number, body: PropertyInput) => t<CreatedBody>('POST', `${f(hid)}/properties`, body),
    updateProperty: (hid: number, id: number, body: PropertyInput) => t<SuccessBody>('PUT', p(hid, id), body),
    equity: (hid: number, id: number) => t<EquitySummary>('GET', `${p(hid, id)}/equity`),
    payments: (hid: number, id: number) => t<MortgagePayment[]>('GET', `${p(hid, id)}/payments`),
    rates: (hid: number, id: number) => t<MortgageRate[]>('GET', `${p(hid, id)}/rates`),
    addRate: (hid: number, id: number, body: RateInput) => t<CreatedBody>('POST', `${p(hid, id)}/rates`, body),
    valuations: (hid: number, id: number) => t<PropertyValuation[]>('GET', `${p(hid, id)}/valuations`),
    income: (hid: number, id: number) => t<PropertyIncome[]>('GET', `${p(hid, id)}/income`),
    createRecord: (hid: number, id: number, kind: PropertyRecordKind, body: PaymentInput | ValuationInput | IncomeInput) => t<CreatedBody>('POST', `${p(hid, id)}/${kind}`, body),
    updateRecord: (hid: number, id: number, kind: PropertyRecordKind, recordId: number, body: PaymentInput | ValuationInput | IncomeInput) =>
      t<SuccessBody>('PUT', `${p(hid, id)}/${kind}/${recordId}`, body),
    removeRecord: (hid: number, id: number, kind: PropertyRecordKind, recordId: number) => t<SuccessBody>('DELETE', `${p(hid, id)}/${kind}/${recordId}`),
    expenses: (hid: number) => t<HouseholdExpense[]>('GET', `${f(hid)}/expenses`),
    createExpense: (hid: number, body: ExpenseInput) => t<CreatedBody>('POST', `${f(hid)}/expenses`, body),
    updateExpense: (hid: number, id: number, body: ExpenseInput) => t<SuccessBody>('PUT', `${f(hid)}/expenses/${id}`, body),
    removeExpense: (hid: number, id: number) => t<SuccessBody>('DELETE', `${f(hid)}/expenses/${id}`),
    vendors: (hid: number) => t<VendorOption[]>('GET', `/api/households/${hid}/vendors`),
  }
}

export const financeKeys = {
  all: (hid: number) => ['finance', hid] as const,
  properties: (hid: number) => ['finance', hid, 'properties'] as const,
  property: (hid: number, id: number) => ['finance', hid, 'property', id] as const,
  equity: (hid: number, id: number) => ['finance', hid, 'property', id, 'equity'] as const,
  records: (hid: number, id: number, kind: PropertyRecordKind | 'rates') => ['finance', hid, 'property', id, kind] as const,
  expenses: (hid: number) => ['finance', hid, 'expenses'] as const,
  vendors: (hid: number) => ['vendors', hid, 'options'] as const,
}

function useFinanceApi() {
  const t = useTransport()
  return useMemo(() => financeApi(t), [t])
}

/** Every finance number depends on the records, so a change refreshes the whole area. */
function useInvalidateFinance(hid: number) {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: financeKeys.all(hid) })
}

// ---------------------------------------------------------------- Queries

export function useProperties(hid: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.properties(hid), queryFn: () => api.properties(hid), enabled: !!hid })
}

export function useProperty(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.property(hid, id), queryFn: () => api.property(hid, id), enabled: !!hid && !!id })
}

export function useEquity(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.equity(hid, id), queryFn: () => api.equity(hid, id), enabled: !!hid && !!id })
}

/** The equity of each property, for the overview. */
export function useEquities(hid: number, ids: number[]) {
  const api = useFinanceApi()
  return useQueries({
    queries: ids.map((id) => ({ queryKey: financeKeys.equity(hid, id), queryFn: () => api.equity(hid, id), enabled: !!hid })),
  })
}

export function usePayments(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.records(hid, id, 'payments'), queryFn: () => api.payments(hid, id), enabled: !!hid && !!id })
}

export function useRates(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.records(hid, id, 'rates'), queryFn: () => api.rates(hid, id), enabled: !!hid && !!id })
}

export function useValuations(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.records(hid, id, 'valuations'), queryFn: () => api.valuations(hid, id), enabled: !!hid && !!id })
}

export function useIncome(hid: number, id: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.records(hid, id, 'income'), queryFn: () => api.income(hid, id), enabled: !!hid && !!id })
}

export function useExpenses(hid: number) {
  const api = useFinanceApi()
  return useQuery({ queryKey: financeKeys.expenses(hid), queryFn: () => api.expenses(hid), enabled: !!hid })
}

/** The vendors for the expense form. A server or demo with no vendors gives an empty list. */
export function useVendorOptions(hid: number, enabled: boolean) {
  const api = useFinanceApi()
  return useQuery({
    queryKey: financeKeys.vendors(hid),
    queryFn: () => api.vendors(hid).catch(() => [] as VendorOption[]),
    enabled: !!hid && enabled,
    staleTime: 60_000,
  })
}

// ---------------------------------------------------------------- Mutations

export function useSaveProperty(hid: number) {
  const api = useFinanceApi()
  const invalidate = useInvalidateFinance(hid)
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: PropertyInput }) =>
      id ? api.updateProperty(hid, id, body).then(() => ({ success: true as const, id })) : api.createProperty(hid, body),
    onSettled: invalidate,
  })
}

export function useAddRate(hid: number, propertyId: number) {
  const api = useFinanceApi()
  const invalidate = useInvalidateFinance(hid)
  return useMutation({ mutationFn: (body: RateInput) => api.addRate(hid, propertyId, body), onSettled: invalidate })
}

export function useSaveRecord<K extends PropertyRecordKind>(hid: number, propertyId: number, kind: K) {
  const api = useFinanceApi()
  const invalidate = useInvalidateFinance(hid)
  type Body = K extends 'payments' ? PaymentInput : K extends 'valuations' ? ValuationInput : IncomeInput
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: Body }) => (id ? api.updateRecord(hid, propertyId, kind, id, body) : api.createRecord(hid, propertyId, kind, body)),
    onSettled: invalidate,
  })
}

export function useRemoveRecord(hid: number, propertyId: number, kind: PropertyRecordKind) {
  const api = useFinanceApi()
  const client = useQueryClient()
  const invalidate = useInvalidateFinance(hid)
  return useMutation({
    mutationFn: (id: number) => api.removeRecord(hid, propertyId, kind, id),
    onMutate: async (id) => {
      const key = financeKeys.records(hid, propertyId, kind)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<{ id: number }[]>(key)
      client.setQueryData<{ id: number }[]>(key, (rows) => rows?.filter((r) => r.id !== id))
      return previous
    },
    onError: (_e, _id, previous) => previous && client.setQueryData(financeKeys.records(hid, propertyId, kind), previous),
    onSettled: invalidate,
  })
}

export function useSaveExpense(hid: number) {
  const api = useFinanceApi()
  const invalidate = useInvalidateFinance(hid)
  return useMutation({
    mutationFn: ({ id, body }: { id?: number; body: ExpenseInput }) => (id ? api.updateExpense(hid, id, body) : api.createExpense(hid, body)),
    onSettled: invalidate,
  })
}

export function useRemoveExpense(hid: number) {
  const api = useFinanceApi()
  const client = useQueryClient()
  const invalidate = useInvalidateFinance(hid)
  return useMutation({
    mutationFn: (id: number) => api.removeExpense(hid, id),
    onMutate: async (id) => {
      const key = financeKeys.expenses(hid)
      await client.cancelQueries({ queryKey: key })
      const previous = client.getQueryData<HouseholdExpense[]>(key)
      client.setQueryData<HouseholdExpense[]>(key, (rows) => rows?.filter((r) => r.id !== id))
      return previous
    },
    onError: (_e, _id, previous) => previous && client.setQueryData(financeKeys.expenses(hid), previous),
    onSettled: invalidate,
  })
}
