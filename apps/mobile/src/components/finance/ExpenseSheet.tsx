import { useState } from 'react'
import { View } from 'react-native'
import { useRemoveExpense, useSaveExpense, useVendorOptions, type HouseholdExpense } from '@/api/finance'
import { Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { todayIso } from '@/lib/dates'
import { space, useColors } from '@/lib/theme'
import { amountText, EXPENSE_CATEGORIES, isIsoDate, parseAmount } from './calc'
import { AmountField, DateField, FieldRow, FormError, SheetFooter } from './parts'

/** Add or edit a household expense. Remount it with a key to start a new draft. */
export function ExpenseSheet({ hid, open, expense, categories = [], onClose }: { hid: number; open: boolean; expense?: HouseholdExpense; categories?: string[]; onClose: () => void }) {
  const c = useColors()
  const save = useSaveExpense(hid)
  const remove = useRemoveExpense(hid)
  const vendors = useVendorOptions(hid, open)
  const [d, setD] = useState(() => ({
    date: expense?.date ?? todayIso(),
    category: expense?.category ?? '',
    description: expense?.description ?? '',
    amount: expense ? amountText(expense.amount) : '',
    vendorId: expense?.vendorId ?? null,
    notes: expense?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const [failure, setFailure] = useState<string | null>(null)
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((x) => ({ ...x, [k]: v }))
  const suggestions = [...new Set([...EXPENSE_CATEGORIES, ...categories])]

  const submit = () => {
    const amount = parseAmount(d.amount)
    const e = {
      date: isIsoDate(d.date) ? null : 'Type a date as YYYY-MM-DD.',
      category: d.category.trim() ? null : 'Type or choose a category.',
      description: d.description.trim() ? null : 'Type a description.',
      amount: amount !== null && amount > 0 ? null : 'Type an amount more than 0.',
    }
    setErrors(e)
    if (Object.values(e).some(Boolean)) return
    save.mutate(
      { id: expense?.id, body: { date: d.date, category: d.category.trim(), description: d.description.trim(), amount: amount!, vendorId: d.vendorId, notes: d.notes.trim() || null } },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
        onError: (err) => setFailure(err.message),
      },
    )
  }

  const vendorList = vendors.data ?? []
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={expense ? 'Edit expense' : 'Add an expense'}
      footer={
        <SheetFooter
          saveLabel={expense ? 'Save' : 'Add expense'}
          onSave={submit}
          busy={save.isPending}
          testID="save-expense"
          deleteTitle={expense ? `Delete "${expense.description}"?` : undefined}
          onDelete={expense ? () => remove.mutate(expense.id, { onSuccess: onClose, onError: (err) => setFailure(err.message) }) : undefined}
        />
      }>
      <Field label="Description" value={d.description} onChangeText={(v) => set('description', v)} placeholder="For example, quarterly water bill" error={errors.description} testID="expense-description" />
      <FieldRow>
        <AmountField label="Amount ($)" value={d.amount} onChange={(v) => set('amount', v)} error={errors.amount} testID="expense-amount" />
        <DateField label="Date" value={d.date} onChange={(v) => set('date', v)} error={errors.date} />
      </FieldRow>
      <View style={{ gap: space.xs }}>
        <Field label="Category" value={d.category} onChangeText={(v) => set('category', v)} placeholder="For example, Insurance" error={errors.category} testID="expense-category" />
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {suggestions.map((cat) => (
            <Chip key={cat} label={cat} selected={d.category === cat} onPress={() => set('category', cat)} />
          ))}
        </Row>
      </View>
      {vendorList.length > 0 && (
        <View style={{ gap: space.xs }}>
          <Text variant="label" color={c.textSoft}>
            Vendor
          </Text>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            <Chip label="None" selected={d.vendorId === null} onPress={() => set('vendorId', null)} />
            {vendorList.map((v) => (
              <Chip key={v.id} label={v.category ? `${v.name} (${v.category})` : v.name} selected={d.vendorId === v.id} onPress={() => set('vendorId', v.id)} />
            ))}
          </Row>
        </View>
      )}
      {expense?.vendorId && !vendorList.some((v) => v.id === expense.vendorId) && expense.vendorName ? <Muted>{`Vendor: ${expense.vendorName}`}</Muted> : null}
      <Field label="Notes" value={d.notes} onChangeText={(v) => set('notes', v)} multiline />
      <FormError message={failure} />
    </Sheet>
  )
}
