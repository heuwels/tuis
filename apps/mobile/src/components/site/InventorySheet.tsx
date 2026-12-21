import { useState } from 'react'
import { View } from 'react-native'
import { useAddInventory, useRemoveInventory, useUpdateInventory, type InventoryFields, type InventoryItem } from '@/api/inventory'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Field, Muted, Row, Sheet } from '@/components/ui'
import { space, useColors } from '@/lib/theme'
import { PlacePicker, placeOf, type Place } from './PlacePicker'

/** Add a thing, or change one. Only the fields that changed are sent. */
export function InventorySheet({ item, onClose }: { item?: InventoryItem; onClose: () => void }) {
  const c = useColors()
  const add = useAddInventory()
  const update = useUpdateInventory()
  const remove = useRemoveInventory()
  const [place, setPlace] = useState<Place>(() => placeOf(item))
  const [draft, setDraft] = useState({
    name: item?.name ?? '',
    category: item?.category ?? '',
    quantity: item?.quantity === null || item?.quantity === undefined ? '' : String(item.quantity),
    spot: item?.spot ?? '',
    notes: item?.notes ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof draft) => (v: string) => setDraft((d) => ({ ...d, [k]: v }))
  const busy = add.isPending || update.isPending || remove.isPending

  const save = () => {
    setError(null)
    if (!draft.name.trim()) return setError('Type a name.')
    const quantity = draft.quantity.trim() === '' ? null : Number(draft.quantity)
    if (quantity !== null && (!Number.isFinite(quantity) || quantity < 0)) return setError('The quantity must be a number.')
    const next: InventoryFields = {
      name: draft.name.trim(),
      category: draft.category.trim() || null,
      quantity,
      spot: draft.spot.trim() || null,
      notes: draft.notes.trim() || null,
      ...place,
    }
    if (!item) return add.mutate({ ...next, name: next.name! }, { onSuccess: onClose, onError: (e) => setError(e.message) })
    const body: InventoryFields = {}
    for (const [k, v] of Object.entries(next) as [keyof InventoryFields, never][]) if (v !== (item[k] ?? null)) body[k] = v
    if (body.featureKey !== undefined || body.siteId !== undefined) Object.assign(body, { siteId: next.siteId, featureKey: next.featureKey })
    if (Object.keys(body).length === 0) return onClose()
    update.mutate({ id: item.id, body }, { onSuccess: onClose, onError: (e) => setError(e.message) })
  }

  const onDelete = async () => {
    if (item && (await confirm(`Delete "${item.name}"?`, 'You cannot undo this.', 'Delete'))) remove.mutate(item.id, { onSuccess: onClose })
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={item ? item.name : 'Add a thing'}
      footer={
        <Row style={{ justifyContent: 'space-between' }}>
          {item ? <Button label="Delete" kind="ghost" icon="trash-outline" onPress={onDelete} disabled={busy} /> : <View />}
          <Button label="Save" onPress={save} busy={busy} testID="inventory-save" />
        </Row>
      }>
      <View style={{ gap: space.md }}>
        <Field label="Name" value={draft.name} onChangeText={set('name')} placeholder="For example Cordless drill" autoFocus={!item} testID="inventory-name" />
        <Row>
          <View style={{ flex: 2 }}>
            <Field label="Category" value={draft.category} onChangeText={set('category')} placeholder="Tools, Garden, Camping" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Quantity" value={draft.quantity} onChangeText={set('quantity')} keyboardType="decimal-pad" />
          </View>
        </Row>
        <PlacePicker label="Where is it?" value={place} onChange={setPlace} />
        <Field label="Spot" value={draft.spot} onChangeText={set('spot')} placeholder="For example Shelf 2, on the left" testID="inventory-spot" />
        <Field label="Notes" value={draft.notes} onChangeText={set('notes')} multiline />
        {error ? (
          <Muted role="alert" style={{ color: c.error }}>
            {error}
          </Muted>
        ) : null}
      </View>
    </Sheet>
  )
}
