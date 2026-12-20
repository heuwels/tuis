import { beforeEach, describe, expect, it } from 'vitest'
import type { EquitySummary, HouseholdExpense, MortgagePayment, MortgageRate, Property, PropertyIncome, PropertyValuation } from '@/api/finance'
import {
  addMonths,
  computeEquity,
  equityShares,
  expenseCategories,
  filterExpenses,
  isIsoDate,
  longDate,
  lvrHistory,
  money,
  monthLabel,
  monthsBetween,
  parseAmount,
  paymentHistory,
  paymentTotals,
  percent,
  portfolio,
  signedMoney,
  thousands,
  totalsByCategory,
  totalsByMonth,
  valueHistory,
  windowStart,
} from '@/components/finance/calc'
import { handle, type DemoDb } from '@/demo/server'
import { seed } from '@/demo/seed'
import { todayIso } from '@/lib/dates'

const payment = (date: string, paymentAmount: number, interestAmount: number, principalAmount: number): MortgagePayment => ({ id: 0, propertyId: 1, date, paymentAmount, interestAmount, principalAmount, notes: null, createdAt: null })
const valuation = (date: string, estimatedValue: number): PropertyValuation => ({ id: 0, propertyId: 1, date, estimatedValue, source: null, notes: null, createdAt: null })
const rate = (effectiveDate: string, annualRate: number): MortgageRate => ({ id: 0, propertyId: 1, effectiveDate, annualRate, notes: null, createdAt: null })
const income = (date: string, amount: number): PropertyIncome => ({ id: 0, propertyId: 1, date, amount, category: 'rent', description: null, tenant: null, notes: null, createdAt: null, updatedAt: null })
const expense = (date: string, category: string, amount: number): HouseholdExpense => ({
  id: Math.random(),
  date,
  category,
  description: category,
  amount,
  vendorId: null,
  receiptUrl: null,
  notes: null,
  householdId: 1,
  createdAt: null,
  updatedAt: null,
  vendorName: null,
})

describe('finance formats', () => {
  it('formats money in Australian dollars', () => {
    expect(money(850000)).toBe('$850,000')
    expect(money(4120.5, true)).toBe('$4,120.50')
    expect(signedMoney(1200)).toBe('+$1,200')
    expect(signedMoney(-300)).toBe('-$300')
  })

  it('formats rates and months', () => {
    expect(percent(0.0599, 2)).toBe('5.99%')
    expect(percent(0.8)).toBe('80.0%')
    expect(percent(null)).toBe('–')
    expect(monthLabel('2025-03')).toBe('Mar 25')
    expect(longDate('2025-03-04')).toBe('4 Mar 2025')
  })

  it('reads typed amounts and dates', () => {
    expect(parseAmount('$1,250.50')).toBe(1250.5)
    expect(parseAmount(' ')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(isIsoDate('2025-02-28')).toBe(true)
    expect(isIsoDate('2025-02-30')).toBe(false)
    expect(isIsoDate('2025-2-3')).toBe(false)
  })

  it('counts months across years', () => {
    expect(addMonths('2025-11', 3)).toBe('2026-02')
    expect(addMonths('2025-01', -1)).toBe('2024-12')
    expect(monthsBetween('2024-11', '2025-02')).toBe(3)
    expect(windowStart('2025-06-17', 12)).toBe('2024-07-01')
  })
})

describe('computeEquity', () => {
  // The same case as src/app/api/__tests__/finance-equity.test.ts on the server.
  const property = { purchasePrice: 500000, loanAmountOriginal: 400000 }
  const payments = [payment('2025-08-01', 2500, 2150, 350), payment('2025-07-01', 2500, 2200, 300), payment('2025-09-01', 2500, 2100, 400)]
  const valuations = [valuation('2025-09-15', 520000), valuation('2025-07-15', 510000)]
  const e = computeEquity(property, payments, valuations, [rate('2025-01-01', 0.06), rate('2025-08-01', 0.0575)], [], '2025-10-10')

  it('finds the loan balance and the parts of the equity', () => {
    expect(e.equityFromPrincipal).toBe(1050)
    expect(e.loanBalance).toBe(400000 - 1050)
    expect(e.currentValue).toBe(520000)
    expect(e.equityFromAppreciation).toBe(20000)
    expect(e.totalEquity).toBe(520000 - 398950)
    expect(e.lvr).toBeCloseTo(398950 / 520000)
    expect(e.currentRate).toBe(0.0575)
  })

  it('totals the payments', () => {
    expect(e.paymentSummary).toEqual({ totalPaid: 7500, totalInterest: 6450, totalPrincipal: 1050, avgMonthlyPayment: 2500 })
    expect(e.totalCosts).toBe(7500)
    expect(e.grossYield).toBeNull()
  })

  it('makes a monthly timeline with a step-function value', () => {
    expect(e.monthlyTimeline.map((t) => t.month)).toEqual(['2025-07', '2025-08', '2025-09', '2025-10'])
    expect(e.monthlyTimeline[0]).toMatchObject({ estimatedValue: 510000, cumulativePrincipal: 300, loanBalance: 399700 })
    expect(e.monthlyTimeline[2].estimatedValue).toBe(520000)
    expect(e.monthlyTimeline[3]).toMatchObject({ cumulativePrincipal: 1050, netCashflow: 0 })
  })

  it('uses the purchase price when there are no valuations', () => {
    const empty = computeEquity(property, [], [], [], [], '2025-10-10')
    expect(empty).toMatchObject({ currentValue: 500000, loanBalance: 400000, totalEquity: 100000, currentRate: null, monthlyTimeline: [] })
  })

  it('makes a yearly yield from the months of income', () => {
    const rented = computeEquity(property, payments, valuations, [], [income('2025-01-01', 2000), income('2025-02-01', 2000), income('2025-03-01', 2000)], '2025-10-10')
    // 6000 over 2 months is 36000 a year, on a value of 520000.
    expect(rented.grossYield).toBeCloseTo(36000 / 520000)
    expect(rented.netCashflow).toBe(6000 - 7500)
    const oneMonth = computeEquity(property, [], [], [], [income('2025-01-01', 2000)], '2025-10-10')
    expect(oneMonth.grossYield).toBeCloseTo(24000 / 500000)
  })

  it('splits the equity bar', () => {
    expect(equityShares(e).principal).toBeCloseTo(1050 / 21050)
    expect(equityShares({ equityFromPrincipal: 0, equityFromAppreciation: 0 }).principal).toBe(0.5)
  })

  it('adds up all the properties', () => {
    const totals = portfolio([e, { ...e, currentValue: 480000, loanBalance: 0 } as EquitySummary])
    expect(totals).toMatchObject({ value: 1000000, loans: 398950, equity: 1000000 - 398950 })
    expect(portfolio([]).lvr).toBeNull()
    expect(paymentTotals(payments)).toEqual({ payment: 7500, interest: 6450, principal: 1050 })
  })
})

describe('expense summaries', () => {
  const rows = [expense('2025-06-02', 'Rates', 600), expense('2025-05-20', 'Utilities', 200), expense('2025-05-01', 'Rates', 600), expense('2024-12-01', 'Garden', 50)]

  it('filters by category and by dates that include both ends', () => {
    expect(filterExpenses(rows, { category: 'Rates', from: '', to: '' })).toHaveLength(2)
    expect(filterExpenses(rows, { category: null, from: '2025-05-01', to: '2025-05-20' })).toHaveLength(2)
    expect(expenseCategories(rows)).toEqual(['Garden', 'Rates', 'Utilities'])
  })

  it('totals by category and by month', () => {
    expect(totalsByCategory(rows)[0]).toEqual({ category: 'Rates', total: 1200, count: 2 })
    const months = totalsByMonth(rows, '2025-06', 3)
    expect(months).toEqual([
      { month: '2025-04', total: 0 },
      { month: '2025-05', total: 800 },
      { month: '2025-06', total: 600 },
    ])
  })
})

describe('finance demo routes', () => {
  let db: DemoDb
  const base = '/api/households/1/finance'
  beforeEach(() => {
    db = seed()
  })

  it('lists the properties of the household only', () => {
    expect((handle(db, 'GET', `${base}/properties`, undefined) as Property[]).map((p) => p.address)).toHaveLength(2)
    expect(handle(db, 'GET', '/api/households/2/finance/properties', undefined)).toEqual([])
    expect(() => handle(db, 'GET', '/api/households/2/finance/properties/1/payments', undefined)).toThrow(/Property not found/)
  })

  it('gives an equity summary that matches the records', () => {
    const e = handle(db, 'GET', `${base}/properties/1/equity`, undefined) as EquitySummary
    const payments = handle(db, 'GET', `${base}/properties/1/payments`, undefined) as MortgagePayment[]
    expect(e.equityFromPrincipal).toBeCloseTo(payments.reduce((s, p) => s + p.principalAmount, 0))
    expect(e.currentValue).toBe(935000)
    expect(e.currentRate).toBe(0.0574)
    expect(e.monthlyTimeline.at(-1)?.month).toBe(todayIso().slice(0, 7))
    expect(payments[0].date >= payments[1].date).toBe(true)
    const unit = handle(db, 'GET', `${base}/properties/2/equity`, undefined) as EquitySummary
    expect(unit.totalIncome).toBeGreaterThan(0)
    expect(unit.grossYield).toBeGreaterThan(0)
  })

  it('creates, edits and deletes a property and its records', () => {
    expect(() => handle(db, 'POST', `${base}/properties`, { address: 'X' })).toThrow(/required/)
    const { id } = handle(db, 'POST', `${base}/properties`, { address: '1 Test St', purchasePrice: 500000, purchaseDate: '2025-01-01', loanAmountOriginal: 400000 }) as { id: number }
    handle(db, 'PUT', `${base}/properties/${id}`, { lender: 'ANZ', householdId: 9 })
    expect(handle(db, 'GET', `${base}/properties/${id}`, undefined)).toMatchObject({ lender: 'ANZ', householdId: 1, loanTermYears: null })

    expect(() => handle(db, 'POST', `${base}/properties/${id}/payments`, { date: '2025-02-01', paymentAmount: 2500 })).toThrow(/required/)
    const pay = handle(db, 'POST', `${base}/properties/${id}/payments`, { date: '2025-02-01', paymentAmount: 2500, interestAmount: 2000, principalAmount: 500 }) as { id: number }
    handle(db, 'PUT', `${base}/properties/${id}/payments/${pay.id}`, { principalAmount: 600 })
    expect((handle(db, 'GET', `${base}/properties/${id}/equity`, undefined) as EquitySummary).loanBalance).toBe(399400)
    handle(db, 'DELETE', `${base}/properties/${id}/payments/${pay.id}`, undefined)
    expect(() => handle(db, 'DELETE', `${base}/properties/${id}/payments/${pay.id}`, undefined)).toThrow(/Payment not found/)

    handle(db, 'POST', `${base}/properties/${id}/rates`, { effectiveDate: '2025-01-01', annualRate: 0.0599 })
    expect(handle(db, 'GET', `${base}/properties/${id}/rates`, undefined)).toEqual([expect.objectContaining({ annualRate: 0.0599, notes: null })])

    const val = handle(db, 'POST', `${base}/properties/${id}/valuations`, { date: '2025-03-01', estimatedValue: 520000 }) as { id: number }
    expect((handle(db, 'GET', `${base}/properties/${id}/equity`, undefined) as EquitySummary).currentValue).toBe(520000)
    handle(db, 'DELETE', `${base}/properties/${id}/valuations/${val.id}`, undefined)
    expect(handle(db, 'GET', `${base}/properties/${id}/valuations`, undefined)).toEqual([])

    expect(() => handle(db, 'POST', `${base}/properties/${id}/income`, { date: '2025-03-01', amount: 100 })).toThrow(/required/)
    handle(db, 'POST', `${base}/properties/${id}/income`, { date: '2025-03-01', amount: 2400, category: 'rent' })
    expect(handle(db, 'GET', `${base}/properties/${id}/income?category=bond`, undefined)).toEqual([])
  })

  it('validates, filters and edits expenses', () => {
    expect(() => handle(db, 'POST', `${base}/expenses`, { date: '2025-01-01', category: 'Rates', description: 'X' })).toThrow(/required/)
    expect(() => handle(db, 'POST', `${base}/expenses`, { date: '2025-01-01', category: 'Rates', description: 'X', amount: 0 })).toThrow(/positive/)
    const { id } = handle(db, 'POST', `${base}/expenses`, { date: '2025-01-01', category: 'Pool', description: 'Pool pump', amount: 640 }) as { id: number }
    expect(handle(db, 'GET', `${base}/expenses?category=Pool`, undefined)).toEqual([expect.objectContaining({ id, vendorName: null })])
    handle(db, 'PUT', `${base}/expenses/${id}`, { amount: 700 })
    expect(handle(db, 'GET', `${base}/expenses/${id}`, undefined)).toMatchObject({ amount: 700 })
    const list = handle(db, 'GET', `${base}/expenses`, undefined) as HouseholdExpense[]
    expect(list.every((e, i) => i === 0 || list[i - 1].date >= e.date)).toBe(true)
    handle(db, 'DELETE', `${base}/expenses/${id}`, undefined)
    expect(() => handle(db, 'GET', `${base}/expenses/${id}`, undefined)).toThrow(/Expense not found/)
    expect(() => handle(db, 'DELETE', '/api/households/2/finance/expenses/' + list[0].id, undefined)).toThrow(/Expense not found/)
  })
})

describe('mortgage chart data', () => {
  it('starts the value history with the purchase, then the valuations by date', () => {
    const points = valueHistory({ purchaseDate: '2025-09-01', purchasePrice: 392500 }, [valuation('2025-12-01', 394000), valuation('2025-11-01', 397000)])
    expect(points).toEqual([
      { date: '2025-09-01', value: 392500 },
      { date: '2025-11-01', value: 397000 },
      { date: '2025-12-01', value: 394000 },
    ])
  })

  it('leaves out the purchase when a valuation is on or before its date', () => {
    expect(valueHistory({ purchaseDate: '2025-09-01', purchasePrice: 1 }, [valuation('2025-09-01', 2)])).toEqual([{ date: '2025-09-01', value: 2 }])
  })

  it('gives the loan to value of each month, and null with no value', () => {
    const t = (month: string, estimatedValue: number, loanBalance: number) => ({ month, estimatedValue, loanBalance, cumulativePrincipal: 0, equity: 0, income: 0, netCashflow: 0 })
    const lvr = lvrHistory([t('2025-09', 392500, 371853.25), t('2025-10', 0, 371500)])
    expect(lvr[0].lvr).toBeCloseTo(0.9474, 4)
    expect(lvr[1].lvr).toBeNull()
  })

  it('puts the payments in date order with their interest and principal', () => {
    const rows = paymentHistory([payment('2025-10-29', 2461, 2108.55, 352.45), payment('2025-09-29', 2461, 2176.91, 284.09)])
    expect(rows.map((r) => r.date)).toEqual(['2025-09-29', '2025-10-29'])
    expect(rows[0]).toEqual({ date: '2025-09-29', interest: 2176.91, principal: 284.09, total: 2461 })
  })

  it('writes the axis in thousands', () => {
    expect(thousands(412000)).toBe('$412k')
    expect(thousands(2500)).toBe('$2.5k')
    expect(thousands(4000)).toBe('$4k')
  })
})
