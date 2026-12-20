// Pure finance calculations and formats. The screens and the demo server use
// them. They do not import React Native, so the unit tests can load them.
import type { EquitySummary, HouseholdExpense, MortgagePayment, MortgageRate, Property, PropertyIncome, PropertyValuation, TimelineEntry } from '@/api/finance'

// ---------------------------------------------------------------- Formats

const whole = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const cents = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** "$850,000" or, with cents, "$4,120.50". */
export function money(value: number, withCents = false): string {
  return (withCents ? cents : whole).format(value)
}

/** "+$1,200" or "-$300". */
export function signedMoney(value: number): string {
  return `${value >= 0 ? '+' : ''}${money(value)}`
}

/** A decimal as a percentage: percent(0.0599) is "5.99%". */
export function percent(value: number | null, digits = 1): string {
  return value === null ? '–' : `${(value * 100).toFixed(digits)}%`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2025-03" is "Mar 25". */
export function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number)
  return `${MONTHS[(m ?? 1) - 1]} ${String(y).slice(2)}`
}

/** "2025-03-04" is "4 Mar 2025". */
export function longDate(date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`
}

/** "2025-03-04" is "4 Mar 25". */
export function shortDay(date: string): string {
  const [y, m, d] = date.slice(0, 10).split('-').map(Number)
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${String(y).slice(2)}`
}

// ---------------------------------------------------------------- Input

/** Read an amount that a person typed, for example "$1,250.50". Gives null for text that is not a number. */
export function parseAmount(text: string): number | null {
  const clean = text.replace(/[$,\s]/g, '')
  if (!clean) return null
  const value = Number(clean)
  return Number.isFinite(value) ? value : null
}

/** True for a real calendar date in the form YYYY-MM-DD. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d
}

/** Shows an amount without float noise in a form field: 0.1 + 0.2 is "0.3". */
export function amountText(value: number): string {
  return String(Math.round(value * 100) / 100)
}

// ---------------------------------------------------------------- Months

/** "2025-03" plus 2 is "2025-05". */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number)
  const index = y * 12 + (m - 1) + count
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`
}

/** The number of whole calendar months from one month to another. */
export function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return (ty - fy) * 12 + (tm - fm)
}

// ---------------------------------------------------------------- Equity

const byDate = <T extends { date: string }>(rows: T[]) => [...rows].sort((a, b) => a.date.localeCompare(b.date))
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/**
 * The equity summary of a property. It follows GET .../properties/:id/equity on
 * the server: the value is the latest valuation (or the purchase price), the
 * loan is the original loan less all principal paid, and the timeline has one
 * entry for each month from the first payment to this month.
 */
export function computeEquity(
  property: Pick<Property, 'purchasePrice' | 'loanAmountOriginal'>,
  paymentRows: MortgagePayment[],
  valuationRows: PropertyValuation[],
  rateRows: MortgageRate[],
  incomeRows: PropertyIncome[],
  today: string,
): EquitySummary {
  const payments = byDate(paymentRows)
  const valuations = byDate(valuationRows)
  const income = byDate(incomeRows)
  const latestRate = [...rateRows].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0]

  const currentValue = valuations.length > 0 ? valuations[valuations.length - 1].estimatedValue : property.purchasePrice
  const totalPrincipal = sum(payments.map((p) => p.principalAmount))
  const loanBalance = property.loanAmountOriginal - totalPrincipal
  const totalPaid = sum(payments.map((p) => p.paymentAmount))
  const totalInterest = sum(payments.map((p) => p.interestAmount))
  const totalIncome = sum(income.map((i) => i.amount))

  let grossYield: number | null = null
  if (income.length > 0 && currentValue > 0) {
    const months = monthsBetween(income[0].date.slice(0, 7), income[income.length - 1].date.slice(0, 7))
    grossYield = months >= 1 ? ((totalIncome / months) * 12) / currentValue : (totalIncome * 12) / currentValue
  }

  const monthlyTimeline: TimelineEntry[] = []
  if (payments.length > 0) {
    const thisMonth = today.slice(0, 7)
    let cumulativePrincipal = 0
    for (let month = payments[0].date.slice(0, 7); month <= thisMonth; month = addMonths(month, 1)) {
      const inMonth = payments.filter((p) => p.date.slice(0, 7) === month)
      cumulativePrincipal += sum(inMonth.map((p) => p.principalAmount))
      let estimatedValue = property.purchasePrice
      for (const v of valuations) if (v.date <= `${month}-31`) estimatedValue = v.estimatedValue
      const monthLoan = property.loanAmountOriginal - cumulativePrincipal
      const monthIncome = sum(income.filter((i) => i.date.slice(0, 7) === month).map((i) => i.amount))
      monthlyTimeline.push({
        month,
        estimatedValue,
        cumulativePrincipal,
        loanBalance: monthLoan,
        equity: estimatedValue - monthLoan,
        income: monthIncome,
        netCashflow: monthIncome - sum(inMonth.map((p) => p.paymentAmount)),
      })
    }
  }

  return {
    currentValue,
    loanBalance,
    totalEquity: currentValue - loanBalance,
    equityFromPrincipal: totalPrincipal,
    equityFromAppreciation: currentValue - property.purchasePrice,
    lvr: currentValue > 0 ? loanBalance / currentValue : null,
    currentRate: latestRate ? latestRate.annualRate : null,
    totalIncome,
    totalCosts: totalPaid,
    netCashflow: totalIncome - totalPaid,
    grossYield,
    paymentSummary: { totalPaid, totalInterest, totalPrincipal, avgMonthlyPayment: payments.length > 0 ? totalPaid / payments.length : 0 },
    monthlyTimeline,
  }
}

/**
 * The parts of the equity bar: the share from principal payments and the share
 * from a rise in value. As on the web, a fall in value or no equity gives 50%.
 */
export function equityShares(e: Pick<EquitySummary, 'equityFromPrincipal' | 'equityFromAppreciation'>): { total: number; principal: number } {
  const total = e.equityFromPrincipal + e.equityFromAppreciation
  return { total, principal: total > 0 ? e.equityFromPrincipal / total : 0.5 }
}

export interface Portfolio {
  value: number
  loans: number
  equity: number
  /** The loan to value ratio of all the properties together. */
  lvr: number | null
  income: number
}

/** The totals of all properties. */
export function portfolio(summaries: EquitySummary[]): Portfolio {
  const value = sum(summaries.map((s) => s.currentValue))
  const loans = sum(summaries.map((s) => s.loanBalance))
  return { value, loans, equity: value - loans, lvr: value > 0 ? loans / value : null, income: sum(summaries.map((s) => s.totalIncome)) }
}

/** The totals row under the payments table. */
export function paymentTotals(payments: MortgagePayment[]) {
  return {
    payment: sum(payments.map((p) => p.paymentAmount)),
    interest: sum(payments.map((p) => p.interestAmount)),
    principal: sum(payments.map((p) => p.principalAmount)),
  }
}

export const totalOf = (rows: { amount: number }[]) => sum(rows.map((r) => r.amount))

// ---------------------------------------------------------------- Expenses

export interface ExpenseFilter {
  category: string | null
  from: string
  to: string
}

/** The same filters as the web list: one category, and a date range that includes both ends. */
export function filterExpenses(expenses: HouseholdExpense[], filter: ExpenseFilter): HouseholdExpense[] {
  return expenses.filter((e) => (!filter.category || e.category === filter.category) && (!filter.from || e.date >= filter.from) && (!filter.to || e.date <= filter.to))
}

/** The categories in use, in alphabetical order. */
export function expenseCategories(expenses: HouseholdExpense[]): string[] {
  return [...new Set(expenses.map((e) => e.category))].sort()
}

/** The total of each category, largest first. */
export function totalsByCategory(expenses: HouseholdExpense[]): { category: string; total: number; count: number }[] {
  const map = new Map<string, { total: number; count: number }>()
  for (const e of expenses) {
    const entry = map.get(e.category) ?? { total: 0, count: 0 }
    entry.total += e.amount
    entry.count += 1
    map.set(e.category, entry)
  }
  return [...map].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.total - a.total || a.category.localeCompare(b.category))
}

/** The total of each month for the given number of months up to and including the last month. Months with no expenses have 0. */
export function totalsByMonth(expenses: HouseholdExpense[], lastMonth: string, count: number): { month: string; total: number }[] {
  const months = Array.from({ length: count }, (_, i) => addMonths(lastMonth, i - count + 1))
  return months.map((month) => ({ month, total: totalOf(expenses.filter((e) => e.date.slice(0, 7) === month)) }))
}

/** The first day of the month that starts a window of the given number of months up to today. */
export function windowStart(today: string, months: number): string {
  return `${addMonths(today.slice(0, 7), -(months - 1))}-01`
}

export const EXPENSE_CATEGORIES = ['Insurance', 'Rates', 'Utilities', 'Repairs', 'Garden', 'Cleaning', 'Internet', 'Other']

/** The points of the home value chart: the purchase price first, then each valuation by date. */
export function valueHistory(property: Pick<Property, 'purchaseDate' | 'purchasePrice'>, valuations: PropertyValuation[]): { date: string; value: number }[] {
  const points = [...valuations].sort((a, b) => a.date.localeCompare(b.date)).map((v) => ({ date: v.date, value: v.estimatedValue }))
  if (!points.length || property.purchaseDate < points[0].date) points.unshift({ date: property.purchaseDate, value: property.purchasePrice })
  return points
}

/** The loan to value ratio for each month of the timeline. Null where the value is not known. */
export function lvrHistory(timeline: TimelineEntry[]): { month: string; lvr: number | null }[] {
  return timeline.map((t) => ({ month: t.month, lvr: t.estimatedValue > 0 ? t.loanBalance / t.estimatedValue : null }))
}

/** The payments in date order, for the chart of interest and principal. */
export function paymentHistory(payments: MortgagePayment[]): { date: string; interest: number; principal: number; total: number }[] {
  return [...payments]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((p) => ({ date: p.date, interest: p.interestAmount, principal: p.principalAmount, total: p.paymentAmount }))
}

/** "$412k" or "$2.5k": the axis of a money chart. */
export function thousands(value: number): string {
  const k = value / 1000
  return `$${k >= 10 || Number.isInteger(k) ? Math.round(k) : k.toFixed(1)}k`
}
