import type { HouseholdExpense, MortgagePayment, MortgageRate, Property, PropertyIncome, PropertyValuation } from '@/api/finance'
import { ApiError } from '@/api/http'
import { computeEquity, addMonths } from '@/components/finance/calc'
import { addDays, todayIso } from '@/lib/dates'
import { defineArea, NO_ROUTE, type DemoRequest } from './areas'
import type { DemoDb } from './server'

// Sample data and routes for the finance area. The routes follow
// src/app/api/households/[householdId]/finance/** on the server.

export interface FinanceState {
  properties: Property[]
  payments: MortgagePayment[]
  rates: MortgageRate[]
  valuations: PropertyValuation[]
  income: PropertyIncome[]
  expenses: Omit<HouseholdExpense, 'vendorName'>[]
}

const round = (n: number) => Math.round(n * 100) / 100

/** Monthly mortgage payments on the 15th, with interest from the rate that applies on each date. */
function amortise(propertyId: number, loan: number, years: number, firstMonth: string, today: string, rates: { from: string; rate: number }[], nextId: () => number): MortgagePayment[] {
  const out: MortgagePayment[] = []
  let balance = loan
  let monthsLeft = years * 12
  for (let month = firstMonth; `${month}-15` <= today; month = addMonths(month, 1)) {
    const date = `${month}-15`
    const annual = [...rates].reverse().find((r) => r.from <= date)?.rate ?? rates[0].rate
    const r = annual / 12
    const payment = round((balance * r) / (1 - (1 + r) ** -monthsLeft))
    const interest = round(balance * r)
    const principal = round(payment - interest)
    balance -= principal
    monthsLeft -= 1
    out.push({ id: nextId(), propertyId, date, paymentAmount: payment, interestAmount: interest, principalAmount: principal, notes: null, createdAt: date })
  }
  return out
}

export function seedFinance(today: string = todayIso()): FinanceState {
  let n = 0
  const nextId = () => ++n
  const d = (days: number) => addDays(today, days)
  const month = today.slice(0, 7)
  const monthDay = (offset: number, day: number) => `${addMonths(month, offset)}-${String(day).padStart(2, '0')}`

  // The family home, bought 38 months ago.
  const homeBought = monthDay(-38, 6)
  const home: Property = {
    id: 1,
    address: '14 Wattle Street, Brunswick VIC',
    purchasePrice: 845000,
    purchaseDate: homeBought,
    loanAmountOriginal: 676000,
    loanTermYears: 30,
    lender: 'Commonwealth Bank',
    notes: 'Offset account linked to the everyday account.',
    householdId: 1,
    createdAt: `${homeBought}T09:00:00.000Z`,
    updatedAt: `${homeBought}T09:00:00.000Z`,
  }
  // An investment unit, bought 26 months ago and rented out.
  const unitBought = monthDay(-26, 20)
  const unit: Property = {
    id: 2,
    address: '3/18 Ocean Parade, Coogee NSW',
    purchasePrice: 612000,
    purchaseDate: unitBought,
    loanAmountOriginal: 489600,
    loanTermYears: 30,
    lender: 'ING',
    notes: null,
    householdId: 1,
    createdAt: `${unitBought}T09:00:00.000Z`,
    updatedAt: `${unitBought}T09:00:00.000Z`,
  }

  const homeRates = [
    { from: homeBought, rate: 0.0619 },
    { from: monthDay(-20, 1), rate: 0.0599 },
    { from: monthDay(-6, 1), rate: 0.0574 },
  ]
  const unitRates = [
    { from: unitBought, rate: 0.0634 },
    { from: monthDay(-9, 1), rate: 0.0609 },
  ]
  const rates: MortgageRate[] = [
    ...homeRates.map((r, i) => ({ id: nextId(), propertyId: 1, effectiveDate: r.from, annualRate: r.rate, notes: i === 0 ? 'Variable rate at settlement' : 'Rate cut', createdAt: r.from })),
    ...unitRates.map((r, i) => ({ id: nextId(), propertyId: 2, effectiveDate: r.from, annualRate: r.rate, notes: i === 0 ? 'Investor rate' : 'Rate cut', createdAt: r.from })),
  ]

  const payments = [
    ...amortise(1, home.loanAmountOriginal, 30, addMonths(homeBought.slice(0, 7), 1), today, homeRates, nextId),
    ...amortise(2, unit.loanAmountOriginal, 30, addMonths(unitBought.slice(0, 7), 1), today, unitRates, nextId),
  ]

  const valuation = (propertyId: number, date: string, estimatedValue: number, source: string): PropertyValuation => ({ id: nextId(), propertyId, date, estimatedValue, source, notes: null, createdAt: date })
  const valuations = [
    valuation(1, monthDay(-26, 10), 868000, 'CoreLogic'),
    valuation(1, monthDay(-14, 2), 902000, 'Bank valuation'),
    valuation(1, monthDay(-2, 18), 935000, 'Agent appraisal'),
    valuation(2, monthDay(-12, 5), 628000, 'CoreLogic'),
    valuation(2, monthDay(-1, 12), 655000, 'Agent appraisal'),
  ]

  // Rent arrives each month. The bond came in when the lease started.
  const income: PropertyIncome[] = [
    { id: nextId(), propertyId: 2, date: monthDay(-25, 1), amount: 2640, category: 'bond', description: 'Bond (4 weeks)', tenant: 'Priya Nair', notes: 'Lodged with NSW Fair Trading', createdAt: null, updatedAt: null },
  ]
  for (let m = addMonths(unitBought.slice(0, 7), 1); `${m}-01` <= today; m = addMonths(m, 1)) {
    const rent = m < addMonths(month, -11) ? 2640 : 2860
    income.push({ id: nextId(), propertyId: 2, date: `${m}-01`, amount: rent, category: 'rent', description: 'Monthly rent', tenant: 'Priya Nair', notes: null, createdAt: null, updatedAt: null })
  }

  const expense = (days: number, category: string, description: string, amount: number, notes: string | null = null): FinanceState['expenses'][number] => ({
    id: nextId(),
    date: d(days),
    category,
    description,
    amount,
    vendorId: null,
    receiptUrl: null,
    notes,
    householdId: 1,
    createdAt: null,
    updatedAt: null,
  })
  const expenses = [
    expense(-3, 'Utilities', 'Electricity bill', 486.2),
    expense(-9, 'Garden', 'Mulch and seedlings', 142.5),
    expense(-20, 'Repairs', 'Fix the leaking tap', 385, 'Plumber came on a Saturday'),
    expense(-34, 'Rates', 'Council rates, quarter 2', 612.4),
    expense(-47, 'Utilities', 'Water bill', 208.15),
    expense(-63, 'Cleaning', 'Carpet clean, three rooms', 320),
    expense(-95, 'Utilities', 'Electricity bill', 431.8),
    expense(-124, 'Rates', 'Council rates, quarter 1', 612.4),
    expense(-140, 'Repairs', 'Gutter guard', 1250),
    expense(-161, 'Insurance', 'Home and contents insurance', 2140, 'Renews each year'),
    expense(-188, 'Utilities', 'Electricity bill', 512.35),
    expense(-214, 'Rates', 'Council rates, quarter 4', 598.9),
    expense(-240, 'Garden', 'Hedge trim', 260),
    expense(-275, 'Utilities', 'Electricity bill', 455.1),
    expense(-305, 'Rates', 'Council rates, quarter 3', 598.9),
    expense(-330, 'Cleaning', 'Window clean', 180),
    expense(-420, 'Insurance', 'Home and contents insurance', 1985),
  ]
  for (let i = 0; i < 12; i++) expenses.push(expense(-(5 + i * 30), 'Internet', 'NBN plan', 89))
  expenses.sort((a, b) => b.date.localeCompare(a.date))

  return { properties: [home, unit], payments, rates, valuations, income, expenses }
}

function notFound(what: string): never {
  throw new ApiError(404, `${what} not found`)
}

/** The name of a vendor, when the demo has vendors. Another area module keeps them. */
function vendorName(core: DemoDb, vendorId: number | null): string | null {
  if (!vendorId) return null
  for (const state of Object.values(core.areas)) {
    const vendors = (state as { vendors?: { id: number; name: string }[] } | undefined)?.vendors
    const found = Array.isArray(vendors) ? vendors.find((v) => v.id === vendorId) : undefined
    if (found) return found.name
  }
  return null
}

/** Copy a body into a record, but never its ID or its household. */
function patch(target: object, body: unknown) {
  const { id: _id, householdId: _householdId, ...rest } = (body ?? {}) as Record<string, unknown>
  Object.assign(target, rest)
}

const byDateDesc = <T extends { date: string }>(rows: T[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date))

function handle(state: FinanceState, req: DemoRequest, core: DemoDb): unknown {
  const { method, parts, params, body } = req
  if (parts[0] !== 'households' || parts[2] !== 'finance') return NO_ROUTE
  const hid = Number(parts[1])
  const created = (id: number) => ({ success: true as const, id })
  const ok = { success: true as const }
  const route = req.route.replace(/^(\w+) households\/:id\/finance/, '$1 ')
  const ownProperty = () => state.properties.find((p) => p.id === Number(parts[4]) && p.householdId === hid) ?? notFound('Property')
  const withVendor = (e: FinanceState['expenses'][number]): HouseholdExpense => ({ ...e, vendorName: vendorName(core, e.vendorId) })

  switch (route) {
    case 'GET /properties':
      return state.properties.filter((p) => p.householdId === hid).sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    case 'POST /properties': {
      const { address, purchasePrice, purchaseDate, loanAmountOriginal, loanTermYears, lender, notes } = body ?? {}
      if (!address || purchasePrice === undefined || !purchaseDate || loanAmountOriginal === undefined) {
        throw new ApiError(400, 'Address, purchasePrice, purchaseDate, and loanAmountOriginal are required')
      }
      const property: Property = { id: req.id(), address, purchasePrice, purchaseDate, loanAmountOriginal, loanTermYears: loanTermYears || null, lender: lender || null, notes: notes || null, householdId: hid, createdAt: req.now(), updatedAt: req.now() }
      state.properties.push(property)
      return created(property.id)
    }
    case 'GET /properties/:id':
      return ownProperty()
    case 'PUT /properties/:id': {
      const property = ownProperty()
      patch(property, body)
      property.updatedAt = req.now()
      return ok
    }
    case 'DELETE /properties/:id': {
      const property = ownProperty()
      state.properties = state.properties.filter((p) => p !== property)
      return ok
    }
    case 'GET /properties/:id/equity': {
      const p = ownProperty()
      const mine = <T extends { propertyId: number }>(rows: T[]) => rows.filter((r) => r.propertyId === p.id)
      return computeEquity(p, mine(state.payments), mine(state.valuations), mine(state.rates), mine(state.income), req.today)
    }

    case 'GET /properties/:id/payments': {
      const p = ownProperty()
      const from = params.get('from')
      const to = params.get('to')
      return byDateDesc(state.payments.filter((x) => x.propertyId === p.id && (!from || x.date >= from) && (!to || x.date <= to)))
    }
    case 'POST /properties/:id/payments': {
      const p = ownProperty()
      const { date, paymentAmount, interestAmount, principalAmount, notes } = body ?? {}
      if (!date || paymentAmount === undefined || interestAmount === undefined || principalAmount === undefined) {
        throw new ApiError(400, 'date, paymentAmount, interestAmount, and principalAmount are required')
      }
      const row: MortgagePayment = { id: req.id(), propertyId: p.id, date, paymentAmount, interestAmount, principalAmount, notes: notes || null, createdAt: req.now() }
      state.payments.push(row)
      return created(row.id)
    }
    case 'GET /properties/:id/rates': {
      const p = ownProperty()
      return state.rates.filter((r) => r.propertyId === p.id).sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))
    }
    case 'POST /properties/:id/rates': {
      const p = ownProperty()
      const { effectiveDate, annualRate, notes } = body ?? {}
      if (!effectiveDate || annualRate === undefined) throw new ApiError(400, 'effectiveDate and annualRate are required')
      const row: MortgageRate = { id: req.id(), propertyId: p.id, effectiveDate, annualRate, notes: notes || null, createdAt: req.now() }
      state.rates.push(row)
      return created(row.id)
    }
    case 'GET /properties/:id/valuations': {
      const p = ownProperty()
      return byDateDesc(state.valuations.filter((v) => v.propertyId === p.id))
    }
    case 'POST /properties/:id/valuations': {
      const p = ownProperty()
      const { date, estimatedValue, source, notes } = body ?? {}
      if (!date || estimatedValue === undefined) throw new ApiError(400, 'date and estimatedValue are required')
      const row: PropertyValuation = { id: req.id(), propertyId: p.id, date, estimatedValue, source: source || null, notes: notes || null, createdAt: req.now() }
      state.valuations.push(row)
      return created(row.id)
    }
    case 'GET /properties/:id/income': {
      const p = ownProperty()
      const category = params.get('category')
      const from = params.get('from')
      const to = params.get('to')
      return byDateDesc(state.income.filter((i) => i.propertyId === p.id && (!category || i.category === category) && (!from || i.date >= from) && (!to || i.date <= to)))
    }
    case 'POST /properties/:id/income': {
      const p = ownProperty()
      const { date, amount, category, description, tenant, notes } = body ?? {}
      if (!date || amount === undefined || !category) throw new ApiError(400, 'date, amount, and category are required')
      const row: PropertyIncome = { id: req.id(), propertyId: p.id, date, amount, category, description: description || null, tenant: tenant || null, notes: notes || null, createdAt: req.now(), updatedAt: req.now() }
      state.income.push(row)
      return created(row.id)
    }
    case 'PUT /properties/:id/payments/:id':
    case 'DELETE /properties/:id/payments/:id':
    case 'PUT /properties/:id/valuations/:id':
    case 'DELETE /properties/:id/valuations/:id':
    case 'PUT /properties/:id/income/:id':
    case 'DELETE /properties/:id/income/:id': {
      const p = ownProperty()
      const kind = parts[5] as 'payments' | 'valuations' | 'income'
      const what = { payments: 'Payment', valuations: 'Valuation', income: 'Income' }[kind]
      const rows = state[kind] as { id: number; propertyId: number }[]
      const row = rows.find((r) => r.id === Number(parts[6]) && r.propertyId === p.id) ?? notFound(what)
      if (method === 'PUT') {
        patch(row, body)
        return ok
      }
      rows.splice(rows.indexOf(row), 1)
      return ok
    }

    case 'GET /expenses': {
      const category = params.get('category')
      const from = params.get('from')
      const to = params.get('to')
      return byDateDesc(state.expenses.filter((e) => e.householdId === hid && (!category || e.category === category) && (!from || e.date >= from) && (!to || e.date <= to))).map(withVendor)
    }
    case 'POST /expenses': {
      const { date, category, description, amount, vendorId, receiptUrl, notes } = body ?? {}
      if (!date || !category || !description || amount === undefined) throw new ApiError(400, 'Date, category, description, and amount are required')
      if (typeof amount !== 'number' || amount <= 0) throw new ApiError(400, 'Amount must be a positive number')
      const row = { id: req.id(), date, category, description, amount, vendorId: vendorId || null, receiptUrl: receiptUrl || null, notes: notes || null, householdId: hid, createdAt: req.now(), updatedAt: req.now() }
      state.expenses.push(row)
      return created(row.id)
    }
    case 'GET /expenses/:id':
    case 'PUT /expenses/:id':
    case 'DELETE /expenses/:id': {
      const row = state.expenses.find((e) => e.id === Number(parts[4]) && e.householdId === hid) ?? notFound('Expense')
      if (method === 'GET') return withVendor(row)
      if (method === 'PUT') {
        patch(row, body)
        row.updatedAt = req.now()
        return ok
      }
      state.expenses = state.expenses.filter((e) => e !== row)
      return ok
    }
  }
  return NO_ROUTE
}

export const finance = defineArea<FinanceState>({
  key: 'finance',
  seed: () => seedFinance(),
  handle,
})
