import { useState, type ReactNode } from 'react'
import { View } from 'react-native'
import { useProperties } from '@/api/finance'
import { useAddPrice, useSaveCost, type RecurringCost } from '@/api/recurring'
import { useVehicles } from '@/api/vehicles'
import { Button, Checkbox, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { useIdentity } from '@/lib/identity'
import { COST_KINDS, dueAfter, OUTCOMES, type CostKind, type Outcome, type Period } from '@/lib/recurring'
import { space, useColors } from '@/lib/theme'
import { amountText, isIsoDate, longDate, parseAmount } from './calc'
import { AmountField, DateField, FieldRow, FormError } from './parts'
import { chargesQuietly, defaultRemindDays, KIND_HINTS, KIND_LABELS, OUTCOME_LABELS, periodLabel, PERIODS, samePeriod } from './recurringLogic'

const DATE_ERROR = 'Type a date as YYYY-MM-DD.'

function Choice({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }}>
      <Text variant="label" color={c.textSoft}>
        {label}
      </Text>
      <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
        {children}
      </Row>
      {hint ? <Muted>{hint}</Muted> : null}
    </View>
  )
}

function CheckLine({ label, body, checked, onPress }: { label: string; body?: string; checked: boolean; onPress: () => void }) {
  return (
    <Row gap={space.md}>
      <Checkbox checked={checked} onPress={onPress} label={label} />
      <View style={{ flex: 1 }}>
        <Text onPress={onPress}>{label}</Text>
        {body ? <Muted>{body}</Muted> : null}
      </View>
    </Row>
  )
}

export interface CostPreset {
  name?: string
  kind?: CostKind
  provider?: string | null
  nextDue?: string | null
  vehicleId?: number
  isRego?: boolean
}

const REMINDERS: { label: string; days: number | null }[] = [
  { label: 'None', days: null },
  { label: 'On the day', days: 0 },
  { label: '7 days before', days: 7 },
  { label: '14 days before', days: 14 },
  { label: '30 days before', days: 30 },
  { label: '60 days before', days: 60 },
]

/** Add or edit a recurring cost. Remount it with a key to start a new draft. */
export function CostSheet({ hid, open, cost, preset, onClose, onSaved }: { hid: number; open: boolean; cost?: RecurringCost; preset?: CostPreset; onClose: () => void; onSaved?: (id: number) => void }) {
  const save = useSaveCost(hid)
  const { users } = useIdentity()
  const vehicles = useVehicles('').data ?? []
  const properties = useProperties(hid).data ?? []
  const [d, setD] = useState(() => ({
    name: cost?.name ?? preset?.name ?? '',
    kind: cost?.kind ?? preset?.kind ?? ('subscription' as CostKind),
    provider: cost?.provider ?? preset?.provider ?? '',
    amount: '',
    period: (cost ? { everyCount: cost.everyCount, everyUnit: cost.everyUnit } : preset ? { everyCount: 1, everyUnit: 'year' } : { everyCount: 1, everyUnit: 'month' }) as Period,
    nextDue: cost ? cost.dueOn : (preset?.nextDue ?? ''),
    autoRenews: cost?.autoRenews ?? !preset?.isRego,
    isEstimate: cost?.isEstimate ?? false,
    userId: cost?.userId ?? null,
    vehicleId: cost?.vehicleId ?? preset?.vehicleId ?? null,
    propertyId: cost?.propertyId ?? null,
    isRego: cost?.isRego ?? preset?.isRego ?? false,
    url: cost?.url ?? '',
    notes: cost?.notes ?? '',
  }))
  // Undefined until the person chooses, so the first choice follows the kind and the period.
  const [remind, setRemind] = useState<number | null | undefined>(cost?.remindDays)
  const [errors, setErrors] = useState<Record<string, string | null>>({})
  const set = (change: Partial<typeof d>) => setD((x) => ({ ...x, ...change }))
  const remindDays = remind === undefined ? defaultRemindDays(d.kind, { ...d.period, autoRenews: d.autoRenews, isEstimate: d.isEstimate }) : remind
  const periods = PERIODS.some((p) => samePeriod(p, d.period)) ? PERIODS : [...PERIODS, d.period]
  const canBeRego = d.kind === 'bill' && d.vehicleId !== null

  const submit = () => {
    const amount = cost ? 0 : parseAmount(d.amount)
    const url = d.url.trim()
    const e = {
      name: d.name.trim() ? null : 'Type a name.',
      amount: amount !== null && amount >= 0 ? null : 'Type the price.',
      nextDue: isIsoDate(d.nextDue) ? null : DATE_ERROR,
    }
    setErrors(e)
    if (Object.values(e).some(Boolean)) return
    // A date that the person did not change keeps the stored one. It says if a renewal has no price yet.
    const nextDue = cost && d.nextDue === cost.dueOn && samePeriod(cost, d.period) ? cost.nextDue : d.nextDue
    save.mutate(
      {
        id: cost?.id,
        amount: amount!,
        body: {
          name: d.name.trim(),
          kind: d.kind,
          provider: d.provider.trim() || null,
          ...d.period,
          nextDue,
          autoRenews: d.autoRenews,
          isEstimate: d.isEstimate,
          remindDays,
          userId: d.userId,
          vehicleId: d.vehicleId,
          propertyId: d.propertyId,
          isRego: canBeRego && d.isRego,
          url: url && !/^https?:\/\//i.test(url) ? `https://${url}` : url || null,
          notes: d.notes.trim() || null,
        },
      },
      {
        onSuccess: (id) => {
          haptics.success()
          onClose()
          onSaved?.(id)
        },
      },
    )
  }

  const forWhom = (userId: number | null, vehicleId: number | null, propertyId: number | null) => set({ userId, vehicleId, propertyId })
  return (
    <Sheet open={open} onClose={onClose} title={cost ? 'Edit recurring cost' : 'Add a recurring cost'} footer={<Button label={cost ? 'Save' : 'Add'} onPress={submit} busy={save.isPending} testID="save-cost" />}>
      <Choice label="Type" hint={KIND_HINTS[d.kind]}>
        {COST_KINDS.map((k) => (
          <Chip key={k} label={KIND_LABELS[k]} selected={d.kind === k} onPress={() => set({ kind: k })} />
        ))}
      </Choice>
      <Field label="Name" value={d.name} onChangeText={(name) => set({ name })} placeholder="For example, home insurance" error={errors.name} testID="cost-name" />
      <Field label="Company (optional)" value={d.provider} onChangeText={(provider) => set({ provider })} testID="cost-provider" />
      <Choice label="How often">
        {periods.map((p) => (
          <Chip key={periodLabel(p)} label={periodLabel(p)} selected={samePeriod(p, d.period)} onPress={() => set({ period: p })} />
        ))}
      </Choice>
      <FieldRow>
        {!cost && <AmountField label="Price each time ($)" value={d.amount} onChange={(amount) => set({ amount })} error={errors.amount} testID="cost-amount" />}
        <Field label="Next due" value={d.nextDue} onChangeText={(nextDue) => set({ nextDue })} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} error={errors.nextDue} testID="cost-due" />
      </FieldRow>
      <CheckLine label="Renews by itself" body="Turn this off for something that lapses if you don't pay, such as a licence." checked={d.autoRenews} onPress={() => set({ autoRenews: !d.autoRenews })} />
      <CheckLine label="The price changes each time" body="For power or water. The totals use the average of the last 12 months." checked={d.isEstimate} onPress={() => set({ isEstimate: !d.isEstimate })} />
      <Choice label="Who or what it's for">
        <Chip label="Household" selected={!d.userId && !d.vehicleId && !d.propertyId} onPress={() => forWhom(null, null, null)} />
        {users.map((u) => (
          <Chip key={`u${u.id}`} label={u.name} icon="person-outline" selected={d.userId === u.id} onPress={() => forWhom(u.id, null, null)} />
        ))}
        {vehicles.map((v) => (
          <Chip key={`v${v.id}`} label={v.name} icon="car-outline" selected={d.vehicleId === v.id} onPress={() => forWhom(null, v.id, null)} />
        ))}
        {properties.map((p) => (
          <Chip key={`p${p.id}`} label={p.address} icon="home-outline" selected={d.propertyId === p.id} onPress={() => forWhom(null, null, p.id)} />
        ))}
      </Choice>
      {canBeRego && <CheckLine label="This is the rego" body="The vehicle shows this due date as its rego expiry." checked={d.isRego} onPress={() => set({ isRego: !d.isRego })} />}
      <Choice label="Reminder">
        {REMINDERS.map((r) => (
          <Chip key={r.label} label={r.label} selected={remindDays === r.days} onPress={() => setRemind(r.days)} />
        ))}
      </Choice>
      <Field label="Website (optional)" value={d.url} onChangeText={(url) => set({ url })} autoCapitalize="none" inputMode="url" />
      <Field label="Notes (optional)" value={d.notes} onChangeText={(notes) => set({ notes })} placeholder="Policy number, excess, what it covers" multiline />
      <FormError message={save.error?.message ?? null} />
    </Sheet>
  )
}

export type PriceMode = 'renew' | 'change' | 'old'

/** Record a renewal, a new price or a price from the past. Remount it with a key to start a new draft. */
export function PriceSheet({ hid, cost, mode, onClose }: { hid: number; cost: RecurringCost; mode: PriceMode | null; onClose: () => void }) {
  const add = useAddPrice(hid, cost.id)
  const [amount, setAmount] = useState(mode === 'renew' && !cost.isEstimate && cost.amount !== null ? amountText(cost.amount) : '')
  const [date, setDate] = useState(mode === 'old' ? '' : cost.needsPrice ? cost.nextDue : todayIso())
  const [provider, setProvider] = useState(cost.provider ?? '')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<{ amount?: string | null; date?: string | null }>({})
  const compares = cost.kind === 'insurance' || cost.kind === 'subscription'
  const title = mode === 'old' ? 'Add an earlier price' : mode === 'change' ? 'Change the price' : cost.isEstimate || cost.kind === 'bill' ? 'Record a payment' : 'Record a renewal'

  const submit = () => {
    const value = parseAmount(amount)
    const e = { amount: value !== null && value >= 0 ? null : 'Type the price.', date: isIsoDate(date) ? null : DATE_ERROR }
    setErrors(e)
    if (e.amount || e.date) return
    add.mutate(
      { amount: value!, date, provider: provider.trim() || null, outcome, notes: notes.trim() || null, renew: mode === 'renew' },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
      },
    )
  }

  return (
    <Sheet open={mode !== null} onClose={onClose} title={title} footer={<Button label="Save" onPress={submit} busy={add.isPending} testID="save-price" />}>
      <FieldRow>
        <AmountField label="Price ($)" value={amount} onChange={setAmount} error={errors.amount} testID="price-amount" />
        {mode === 'old' ? (
          <Field label="Date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} error={errors.date} testID="price-date" />
        ) : (
          <DateField label="Date" value={date} onChange={setDate} error={errors.date} testID="price-date" />
        )}
      </FieldRow>
      {compares && mode !== 'change' && (
        <Choice label="What did you do?">
          {OUTCOMES.map((o) => (
            <Chip key={o} label={OUTCOME_LABELS[o]} selected={outcome === o} onPress={() => setOutcome(outcome === o ? null : o)} />
          ))}
        </Choice>
      )}
      {(compares || mode === 'old') && <Field label="Company" value={provider} onChangeText={setProvider} testID="price-provider" />}
      <Field label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Other quotes you got, what you asked for" multiline />
      {mode === 'renew' && isIsoDate(date) && <Muted>{`Next due ${longDate(dueAfter(cost.nextDue, cost, date))}.`}</Muted>}
      <FormError message={add.error?.message ?? null} />
    </Sheet>
  )
}

/** The main action for a cost: a renewal moves the due date, a price rise in a monthly plan does not. */
export const mainMode = (cost: RecurringCost): PriceMode => (chargesQuietly(cost) ? 'change' : 'renew')
