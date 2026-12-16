import { useState } from 'react'
import { View } from 'react-native'
import { useSaveQuote, useVendors, type Quote, type QuoteStatus, type QuoteWriteRequest } from '@/api/house'
import { DateField } from '@/components/appliances/shared'
import { validDate } from '@/components/appliances/warranty'
import { Button, Chip, Field, Muted, Row, Sheet, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { space, useColors } from '@/lib/theme'
import { money, parseAmount, partsTotal, QUOTE_STATUSES, STATUS_LABELS } from './money'

interface Draft {
  description: string
  vendorId: number | null
  total: string
  labour: string
  materials: string
  other: string
  status: QuoteStatus
  receivedDate: string
  notes: string
}

const str = (n: number | null | undefined) => (n == null ? '' : String(n))

function fromQuote(q: Quote | undefined, vendorId: number | null | undefined): Draft {
  if (!q) return { description: '', vendorId: vendorId ?? null, total: '', labour: '', materials: '', other: '', status: 'pending', receivedDate: todayIso(), notes: '' }
  return {
    description: q.description,
    vendorId: q.vendorId,
    total: str(q.total),
    labour: str(q.labour),
    materials: str(q.materials),
    other: str(q.other),
    status: (QUOTE_STATUSES as readonly string[]).includes(q.status) ? (q.status as QuoteStatus) : 'pending',
    receivedDate: q.receivedDate ?? '',
    notes: q.notes ?? '',
  }
}

/** The form to add or change a quote. Remount it with a new key to reset it. */
export function QuoteFormSheet({ open, quote, vendorId, onClose, onSaved }: { open: boolean; quote?: Quote; vendorId?: number | null; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveQuote()
  const vendors = useVendors()
  const [draft, setDraft] = useState<Draft>(() => fromQuote(quote, vendorId))
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))

  const labour = parseAmount(draft.labour)
  const materials = parseAmount(draft.materials)
  const other = parseAmount(draft.other)
  const sum = partsTotal([labour, materials, other])
  const total = parseAmount(draft.total)
  const badPart = [draft.labour, draft.materials, draft.other].some((v) => v.trim() && parseAmount(v) === null)
  const vendorList = [...(vendors.data ?? [])].sort((a, b) => a.name.localeCompare(b.name))

  const submit = () => {
    if (!draft.description.trim()) return setError('Type a description of the work.')
    if (total === null) return setError('Type the total amount as a number.')
    if (badPart) return setError('Type each part as a number, or leave it empty.')
    if (!validDate(draft.receivedDate)) return setError('Type the date as YYYY-MM-DD.')
    const body: QuoteWriteRequest = {
      description: draft.description.trim(),
      vendorId: draft.vendorId,
      total,
      status: draft.status,
      receivedDate: draft.receivedDate.trim() || null,
      notes: draft.notes.trim() || null,
    }
    // A new quote leaves out the empty parts, as the web app does. An edit clears them.
    if (labour !== null || quote) body.labour = labour
    if (materials !== null || quote) body.materials = materials
    if (other !== null || quote) body.other = other
    save.mutate(
      { id: quote?.id, body },
      {
        onSuccess: (r) => {
          haptics.success()
          onSaved?.(r.id)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title={quote ? 'Edit quote' : 'New quote'} footer={<Button label={quote ? 'Save' : 'Add quote'} onPress={submit} busy={save.isPending} testID="save-quote" />}>
      <Field label="Description" value={draft.description} onChangeText={(v) => set('description', v)} placeholder="For example, Fix the back fence" testID="quote-description" />
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Vendor
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          <Chip label="None" selected={draft.vendorId === null} onPress={() => set('vendorId', null)} />
          {vendorList.map((v) => (
            <Chip key={v.id} label={v.category ? `${v.name} (${v.category})` : v.name} selected={draft.vendorId === v.id} onPress={() => set('vendorId', v.id)} />
          ))}
        </Row>
        {vendors.isPending && <Muted>Loading the vendors.</Muted>}
      </View>
      <View style={{ gap: space.xs }}>
        <Text variant="label" color={c.textSoft}>
          Status
        </Text>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {QUOTE_STATUSES.map((s) => (
            <Chip key={s} label={STATUS_LABELS[s]} selected={draft.status === s} onPress={() => set('status', s)} />
          ))}
        </Row>
      </View>
      <Field label="Total ($)" value={draft.total} onChangeText={(v) => set('total', v)} placeholder="0.00" keyboardType="decimal-pad" testID="quote-total" />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Labour ($)" value={draft.labour} onChangeText={(v) => set('labour', v)} placeholder="0.00" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Materials ($)" value={draft.materials} onChangeText={(v) => set('materials', v)} placeholder="0.00" keyboardType="decimal-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Other ($)" value={draft.other} onChangeText={(v) => set('other', v)} placeholder="0.00" keyboardType="decimal-pad" />
        </View>
      </Row>
      {sum !== null && sum !== total && (
        <Row style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <Muted>{`The parts add up to ${money(sum, true)}.`}</Muted>
          <Button label={`Use ${money(sum, true)} as the total`} kind="ghost" onPress={() => set('total', String(sum))} />
        </Row>
      )}
      <DateField label="Date received" value={draft.receivedDate} onChange={(v) => set('receivedDate', v)} quick="past" />
      <Field label="Notes" value={draft.notes} onChangeText={(v) => set('notes', v)} multiline />
      {error && (
        <Muted style={{ color: c.error }} role="alert">
          {error}
        </Muted>
      )}
    </Sheet>
  )
}
