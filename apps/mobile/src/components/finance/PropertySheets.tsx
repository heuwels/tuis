import { useState } from 'react'
import {
  INCOME_CATEGORIES,
  useAddRate,
  useRemoveRecord,
  useSaveProperty,
  useSaveRecord,
  type MortgagePayment,
  type Property,
  type PropertyIncome,
  type PropertyValuation,
} from '@/api/finance'
import { Chip, Field, Row, Sheet } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { todayIso } from '@/lib/dates'
import { amountText, isIsoDate, parseAmount } from './calc'
import { AmountField, DateField, FieldRow, FormError, SheetFooter } from './parts'

// The form sheets of a property and its records. Each sheet keeps its draft in
// state that starts from the props. The parent remounts it with a key.

type Errors = Record<string, string | null>
const dateError = (v: string) => (isIsoDate(v) ? null : 'Type a date as YYYY-MM-DD.')
const amountError = (v: string, allowZero = true) => {
  const n = parseAmount(v)
  if (n === null) return 'Type an amount.'
  if (n < 0 || (!allowZero && n === 0)) return 'Type an amount more than 0.'
  return null
}
const hasErrors = (e: Errors) => Object.values(e).some(Boolean)
const text = (v: string) => v.trim() || null

// ---------------------------------------------------------------- Property

export function PropertySheet({ hid, open, property, onClose, onSaved }: { hid: number; open: boolean; property?: Property; onClose: () => void; onSaved?: (id: number) => void }) {
  const save = useSaveProperty(hid)
  const [d, setD] = useState(() => ({
    address: property?.address ?? '',
    purchasePrice: property ? amountText(property.purchasePrice) : '',
    purchaseDate: property?.purchaseDate ?? '',
    loan: property ? amountText(property.loanAmountOriginal) : '',
    term: property?.loanTermYears ? String(property.loanTermYears) : '',
    lender: property?.lender ?? '',
    notes: property?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }))

  const submit = () => {
    const term = d.term.trim() ? Number(d.term) : null
    const e: Errors = {
      address: d.address.trim() ? null : 'Type the address.',
      purchasePrice: amountError(d.purchasePrice),
      purchaseDate: dateError(d.purchaseDate),
      loan: amountError(d.loan),
      term: term === null || (Number.isInteger(term) && term >= 1 && term <= 50) ? null : 'Type a number of years from 1 to 50.',
    }
    setErrors(e)
    if (hasErrors(e)) return
    save.mutate(
      {
        id: property?.id,
        body: {
          address: d.address.trim(),
          purchasePrice: parseAmount(d.purchasePrice)!,
          purchaseDate: d.purchaseDate,
          loanAmountOriginal: parseAmount(d.loan)!,
          loanTermYears: term,
          lender: text(d.lender),
          notes: text(d.notes),
        },
      },
      {
        onSuccess: (r) => {
          haptics.success()
          onSaved?.(r.id)
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title={property ? 'Edit property' : 'Add a property'} footer={<SheetFooter saveLabel={property ? 'Save' : 'Add property'} onSave={submit} busy={save.isPending} testID="save-property" />}>
      <Field label="Address" value={d.address} onChangeText={set('address')} placeholder="12 Example Street, Suburb" error={errors.address} testID="property-address" />
      <FieldRow>
        <AmountField label="Purchase price ($)" value={d.purchasePrice} onChange={set('purchasePrice')} placeholder="850000" error={errors.purchasePrice} testID="property-price" />
        <AmountField label="Original loan ($)" value={d.loan} onChange={set('loan')} placeholder="680000" error={errors.loan} testID="property-loan" />
      </FieldRow>
      <DateField label="Purchase date" value={d.purchaseDate} onChange={set('purchaseDate')} error={errors.purchaseDate} testID="property-date" />
      <FieldRow>
        <Field label="Loan term (years)" value={d.term} onChangeText={set('term')} keyboardType="number-pad" placeholder="30" error={errors.term} />
        <Field label="Lender" value={d.lender} onChangeText={set('lender')} placeholder="For example, Commonwealth Bank" />
      </FieldRow>
      <Field label="Notes" value={d.notes} onChangeText={set('notes')} multiline />
      <FormError message={failure} />
    </Sheet>
  )
}

// ---------------------------------------------------------------- Payment

export function PaymentSheet({ hid, propertyId, open, payment, onClose }: { hid: number; propertyId: number; open: boolean; payment?: MortgagePayment; onClose: () => void }) {
  const save = useSaveRecord(hid, propertyId, 'payments')
  const remove = useRemoveRecord(hid, propertyId, 'payments')
  const [d, setD] = useState(() => ({
    date: payment?.date ?? todayIso(),
    payment: payment ? amountText(payment.paymentAmount) : '',
    interest: payment ? amountText(payment.interestAmount) : '',
    principal: payment ? amountText(payment.principalAmount) : '',
    notes: payment?.notes ?? '',
  }))
  // Until a person types the principal, it is the payment less the interest.
  const [autoPrincipal, setAutoPrincipal] = useState(!payment)
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)

  const change = (k: 'payment' | 'interest', v: string) =>
    setD((x) => {
      const next = { ...x, [k]: v }
      const p = parseAmount(next.payment)
      const i = parseAmount(next.interest)
      if (autoPrincipal && p !== null && i !== null) next.principal = amountText(p - i)
      return next
    })

  const submit = () => {
    const e: Errors = { date: dateError(d.date), payment: amountError(d.payment), interest: amountError(d.interest), principal: amountError(d.principal) }
    setErrors(e)
    if (hasErrors(e)) return
    const body = { date: d.date, paymentAmount: parseAmount(d.payment)!, interestAmount: parseAmount(d.interest)!, principalAmount: parseAmount(d.principal)!, notes: text(d.notes) }
    save.mutate(
      { id: payment?.id, body },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={payment ? 'Edit payment' : 'Add a payment'}
      footer={<SheetFooter saveLabel={payment ? 'Save' : 'Add payment'} onSave={submit} busy={save.isPending} testID="save-payment" deleteTitle="Delete this payment?" onDelete={payment ? () => remove.mutate(payment.id, { onSuccess: onClose }) : undefined} />}>
      <DateField label="Date" value={d.date} onChange={(v) => setD((x) => ({ ...x, date: v }))} error={errors.date} />
      <FieldRow>
        <AmountField label="Payment ($)" value={d.payment} onChange={(v) => change('payment', v)} error={errors.payment} testID="payment-amount" />
        <AmountField label="Interest ($)" value={d.interest} onChange={(v) => change('interest', v)} error={errors.interest} testID="payment-interest" />
        <AmountField
          label="Principal ($)"
          value={d.principal}
          onChange={(v) => {
            setAutoPrincipal(false)
            setD((x) => ({ ...x, principal: v }))
          }}
          error={errors.principal}
          testID="payment-principal"
        />
      </FieldRow>
      <Field label="Notes" value={d.notes} onChangeText={(v) => setD((x) => ({ ...x, notes: v }))} multiline />
      <FormError message={failure ?? remove.error?.message ?? null} />
    </Sheet>
  )
}

// ---------------------------------------------------------------- Rate

export function RateSheet({ hid, propertyId, open, onClose }: { hid: number; propertyId: number; open: boolean; onClose: () => void }) {
  const add = useAddRate(hid, propertyId)
  const [d, setD] = useState({ date: todayIso(), rate: '', notes: '' })
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)

  const submit = () => {
    const rate = parseAmount(d.rate.replace('%', ''))
    const e: Errors = { date: dateError(d.date), rate: rate !== null && rate >= 0 && rate <= 100 ? null : 'Type a rate from 0 to 100.' }
    setErrors(e)
    if (hasErrors(e)) return
    add.mutate(
      // The server keeps the rate as a decimal.
      { effectiveDate: d.date, annualRate: Math.round(rate! * 100) / 10000, notes: text(d.notes) },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Add a rate" footer={<SheetFooter saveLabel="Add rate" onSave={submit} busy={add.isPending} testID="save-rate" />}>
      <DateField label="Start date" value={d.date} onChange={(v) => setD((x) => ({ ...x, date: v }))} error={errors.date} />
      <AmountField label="Annual rate (%)" value={d.rate} onChange={(v) => setD((x) => ({ ...x, rate: v }))} placeholder="5.99" error={errors.rate} testID="rate-value" />
      <Field label="Notes" value={d.notes} onChangeText={(v) => setD((x) => ({ ...x, notes: v }))} multiline />
      <FormError message={failure} />
    </Sheet>
  )
}

// ---------------------------------------------------------------- Valuation

export function ValuationSheet({ hid, propertyId, open, valuation, onClose }: { hid: number; propertyId: number; open: boolean; valuation?: PropertyValuation; onClose: () => void }) {
  const save = useSaveRecord(hid, propertyId, 'valuations')
  const remove = useRemoveRecord(hid, propertyId, 'valuations')
  const [d, setD] = useState(() => ({
    date: valuation?.date ?? todayIso(),
    value: valuation ? amountText(valuation.estimatedValue) : '',
    source: valuation?.source ?? '',
    notes: valuation?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)

  const submit = () => {
    const e: Errors = { date: dateError(d.date), value: amountError(d.value) }
    setErrors(e)
    if (hasErrors(e)) return
    save.mutate(
      { id: valuation?.id, body: { date: d.date, estimatedValue: parseAmount(d.value)!, source: text(d.source), notes: text(d.notes) } },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={valuation ? 'Edit valuation' : 'Add a valuation'}
      footer={<SheetFooter saveLabel={valuation ? 'Save' : 'Add valuation'} onSave={submit} busy={save.isPending} testID="save-valuation" deleteTitle="Delete this valuation?" onDelete={valuation ? () => remove.mutate(valuation.id, { onSuccess: onClose }) : undefined} />}>
      <DateField label="Date" value={d.date} onChange={(v) => setD((x) => ({ ...x, date: v }))} error={errors.date} />
      <AmountField label="Estimated value ($)" value={d.value} onChange={(v) => setD((x) => ({ ...x, value: v }))} placeholder="900000" error={errors.value} testID="valuation-value" />
      <Field label="Source" value={d.source} onChangeText={(v) => setD((x) => ({ ...x, source: v }))} placeholder="For example, CoreLogic or an agent appraisal" />
      <Field label="Notes" value={d.notes} onChangeText={(v) => setD((x) => ({ ...x, notes: v }))} multiline />
      <FormError message={failure ?? remove.error?.message ?? null} />
    </Sheet>
  )
}

// ---------------------------------------------------------------- Income

export const incomeCategoryLabel = (c: string) => c.charAt(0).toUpperCase() + c.slice(1)

export function IncomeSheet({ hid, propertyId, open, income, onClose }: { hid: number; propertyId: number; open: boolean; income?: PropertyIncome; onClose: () => void }) {
  const save = useSaveRecord(hid, propertyId, 'income')
  const remove = useRemoveRecord(hid, propertyId, 'income')
  const [d, setD] = useState(() => ({
    date: income?.date ?? todayIso(),
    amount: income ? amountText(income.amount) : '',
    category: income?.category ?? 'rent',
    tenant: income?.tenant ?? '',
    description: income?.description ?? '',
    notes: income?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Errors>({})
  const [failure, setFailure] = useState<string | null>(null)
  const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }))

  const submit = () => {
    const e: Errors = { date: dateError(d.date), amount: amountError(d.amount) }
    setErrors(e)
    if (hasErrors(e)) return
    save.mutate(
      { id: income?.id, body: { date: d.date, amount: parseAmount(d.amount)!, category: d.category, description: text(d.description), tenant: text(d.tenant), notes: text(d.notes) } },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={income ? 'Edit income' : 'Add income'}
      footer={<SheetFooter saveLabel={income ? 'Save' : 'Add income'} onSave={submit} busy={save.isPending} testID="save-income" deleteTitle="Delete this income?" onDelete={income ? () => remove.mutate(income.id, { onSuccess: onClose }) : undefined} />}>
      <FieldRow>
        <DateField label="Date" value={d.date} onChange={set('date')} error={errors.date} />
        <AmountField label="Amount ($)" value={d.amount} onChange={set('amount')} error={errors.amount} testID="income-amount" />
      </FieldRow>
      <Row style={{ flexWrap: 'wrap' }}>
        {INCOME_CATEGORIES.map((cat) => (
          <Chip key={cat} label={incomeCategoryLabel(cat)} selected={d.category === cat} onPress={() => set('category')(cat)} />
        ))}
      </Row>
      <Field label="Tenant" value={d.tenant} onChangeText={set('tenant')} placeholder="Name of the tenant" />
      <Field label="Description" value={d.description} onChangeText={set('description')} placeholder="For example, monthly rent" />
      <Field label="Notes" value={d.notes} onChangeText={set('notes')} multiline />
      <FormError message={failure ?? remove.error?.message ?? null} />
    </Sheet>
  )
}
