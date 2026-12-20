import { useState } from 'react'
import { View } from 'react-native'
import { useAddProjectItem, useRemoveProjectItem, useUpdateProjectItem, type ItemKind, type ProjectItem } from '@/api/projects'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Chip, Field, Muted, Row, Sheet } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { DRAFT_FIELDS, SOURCE_LABELS, draftFrom, itemPayload, type ItemDraft } from '@/lib/projects'
import { space, useColors } from '@/lib/theme'

const KIND_NAMES: Record<ItemKind, string> = { material: 'material', equipment: 'equipment', step: 'step', question: 'question' }

const LABELS: Record<ItemKind, Partial<Record<keyof ItemDraft, string>>> = {
  material: { name: 'Name', section: 'Group', quantity: 'Quantity', unit: 'Unit', unitPrice: 'Price for one unit', supplier: 'Supplier', url: 'Link', body: 'Notes' },
  equipment: { name: 'Name', quantity: 'Quantity', unit: 'Unit', unitPrice: 'Price for one unit', supplier: 'Supplier', url: 'Link', body: 'Notes' },
  step: { name: 'Step', section: 'Phase', duration: 'Time', body: 'How to do it' },
  question: { name: 'Question', body: 'Answer' },
}

const PLACEHOLDERS: Partial<Record<keyof ItemDraft, string>> = {
  section: 'For example Base',
  unit: 'each, m², bag',
  duration: 'For example 2 h',
}

/**
 * Add an item, or change one. A change sends only the fields that changed,
 * so that a new plan from Claude keeps the household's version of them.
 */
export function ItemSheet({ open, onClose, projectId, kind, item }: { open: boolean; onClose: () => void; projectId: number; kind: ItemKind; item?: ProjectItem }) {
  const c = useColors()
  const add = useAddProjectItem(projectId)
  const update = useUpdateProjectItem(projectId)
  const remove = useRemoveProjectItem(projectId)
  const [draft, setDraft] = useState<ItemDraft>(() => draftFrom(item))
  const [error, setError] = useState<string | null>(null)
  const set = (field: keyof ItemDraft) => (value: string) => setDraft((d) => ({ ...d, [field]: value }))
  const busy = add.isPending || update.isPending || remove.isPending
  const fromClaude = item?.origin === 'claude'

  const save = () => {
    const result = itemPayload(kind, draft, item)
    if ('error' in result) return setError(result.error)
    const done = () => {
      haptics.success()
      onClose()
    }
    if (item) {
      if (Object.keys(result.fields).length === 0) return onClose()
      update.mutate({ itemId: item.id, body: result.fields }, { onSuccess: done })
    } else {
      add.mutate({ kind, ...(result.fields as { name: string }) }, { onSuccess: done })
    }
  }

  const onRemove = async () => {
    if (!item) return
    const message = fromClaude ? 'It stays out of the plan when Claude updates the plan. You can bring it back.' : 'You cannot undo this.'
    if (await confirm(`Remove "${item.name}"?`, message, 'Remove')) remove.mutate(item.id, { onSuccess: onClose })
  }

  const fields = DRAFT_FIELDS[kind]
  const labels = LABELS[kind]
  const mutationError = add.error ?? update.error ?? remove.error

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={item ? `Change the ${KIND_NAMES[kind]}` : `Add a ${KIND_NAMES[kind]}`}
      footer={<Button label={item ? 'Save' : 'Add'} onPress={save} busy={busy} testID="project-item-save" />}>
      {fromClaude && <Muted>Claude keeps your changes when it updates the plan.</Muted>}
      {fields.map((field) => {
        if (field === 'source') {
          return (
            <View key={field} style={{ gap: space.xs }}>
              <Muted>Source</Muted>
              <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
                {(Object.keys(SOURCE_LABELS) as (keyof typeof SOURCE_LABELS)[]).map((s) => (
                  <Chip key={s} label={SOURCE_LABELS[s]} selected={draft.source === s} onPress={() => set('source')(draft.source === s ? '' : s)} />
                ))}
              </Row>
            </View>
          )
        }
        const multiline = field === 'body'
        const numeric = field === 'quantity' || field === 'unitPrice'
        return (
          <Field
            key={field}
            label={labels[field]}
            value={draft[field]}
            onChangeText={set(field)}
            placeholder={PLACEHOLDERS[field]}
            multiline={multiline}
            style={multiline ? { minHeight: 96, textAlignVertical: 'top' } : undefined}
            keyboardType={numeric ? 'decimal-pad' : field === 'url' ? 'url' : 'default'}
            autoCapitalize={field === 'url' ? 'none' : 'sentences'}
            testID={`project-item-${field}`}
          />
        )
      })}
      {(error || mutationError) && <Muted style={{ color: c.error }}>{error ?? mutationError?.message}</Muted>}
      {item && (
        <Row style={{ flexWrap: 'wrap' }}>
          {item.removed || item.dropped ? (
            <Button label="Bring it back" kind="secondary" icon="arrow-undo-outline" onPress={() => update.mutate({ itemId: item.id, body: { restore: true } }, { onSuccess: onClose })} />
          ) : (
            <Button label="Remove" kind="ghost" icon="trash-outline" onPress={onRemove} testID="project-item-remove" />
          )}
        </Row>
      )}
    </Sheet>
  )
}
