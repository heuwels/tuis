import { Ionicons } from '@expo/vector-icons'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import { useAddItem, useClearChecked, useDeleteList, useEditItem, useRemoveItem, useSaveList, useShoppingList, useShoppingLists, useSuggestions, useToggleItem } from '@/api/hooks'
import type { ShoppingItem, ShoppingListSummary } from '@/api/types'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Checkbox, Chip, ChipRow, EmptyState, ErrorState, Field, IconButton, Loading, Muted, Row, Screen, SectionHeader, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useIdentity } from '@/lib/identity'
import { getItem, setItem } from '@/lib/storage'
import { LIST_COLORS, parseItem } from '@/lib/shopping'
import { fonts, radius, space, useColors, useLayoutClass } from '@/lib/theme'

const KEY_LIST = 'tuis:shopping-list'

function ListForm({ list, onClose }: { list: ShoppingListSummary | null | undefined; onClose: (createdId?: number) => void }) {
  const save = useSaveList()
  const remove = useDeleteList()
  const [name, setName] = useState(list?.name ?? '')
  const [color, setColor] = useState(list?.color ?? LIST_COLORS[0])
  const open = list !== undefined
  const submit = () => name.trim() && save.mutate({ id: list?.id, name: name.trim(), color }, { onSuccess: (r) => onClose(r.id) })
  return (
    <Sheet
      open={open}
      onClose={() => onClose()}
      title={list ? 'Edit list' : 'New list'}
      footer={
        <>
          <Button label={list ? 'Save' : 'Add list'} onPress={submit} disabled={!name.trim()} busy={save.isPending} />
          {list && (
            <Button
              label="Delete list"
              kind="ghost"
              icon="trash-outline"
              onPress={async () => {
                if (await confirm(`Delete "${list.name}"?`, 'This deletes all the items on the list.', 'Delete')) remove.mutate(list.id, { onSuccess: () => onClose() })
              }}
            />
          )}
        </>
      }>
      <Field label="Name" value={name} onChangeText={setName} placeholder="Groceries" autoFocus onSubmitEditing={submit} />
      <Row style={{ flexWrap: 'wrap' }}>
        {LIST_COLORS.map((col) => (
          <Pressable key={col} onPress={() => setColor(col)} accessibilityRole="radio" accessibilityState={{ checked: color === col }} accessibilityLabel={`Colour ${col}`}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: col, borderWidth: 3, borderColor: color === col ? '#fff' : 'transparent', outlineColor: col, outlineWidth: color === col ? 2 : 0, outlineStyle: 'solid' }} />
          </Pressable>
        ))}
      </Row>
    </Sheet>
  )
}

function EditItem({ item, listId, onClose }: { item: ShoppingItem | null; listId: number; onClose: () => void }) {
  const c = useColors()
  const edit = useEditItem(listId)
  const [name, setName] = useState(item?.name ?? '')
  const [quantity, setQuantity] = useState(item?.quantity ?? '')
  const submit = () => item && name.trim() && edit.mutate({ id: item.id, name: name.trim(), quantity: quantity.trim() || null }, { onSuccess: onClose })
  return (
    <Sheet open={item !== null} onClose={onClose} title="Edit item" footer={<Button label="Save" onPress={submit} disabled={!name.trim()} busy={edit.isPending} testID="save-item" />}>
      <Field label="Name" value={name} onChangeText={setName} onSubmitEditing={submit} testID="item-name" />
      <Field label="Quantity (optional)" value={quantity} onChangeText={setQuantity} placeholder="500 g" onSubmitEditing={submit} testID="item-quantity" />
      {edit.error && <Muted style={{ color: c.error }}>{edit.error.message}</Muted>}
    </Sheet>
  )
}

function ItemRow({ item, onToggle, onEdit, onRemove }: { item: ShoppingItem; onToggle: () => void; onEdit: () => void; onRemove: () => void }) {
  const c = useColors()
  const checked = !!item.checked
  return (
    <Row style={{ paddingVertical: space.sm + 2, paddingHorizontal: space.lg, gap: space.md }}>
      <Checkbox checked={checked} onPress={onToggle} label={item.name} />
      <Pressable style={{ flex: 1 }} onPress={onToggle} accessibilityElementsHidden importantForAccessibility="no">
        <Text style={checked ? { color: c.muted, textDecorationLine: 'line-through' } : undefined}>{item.name}</Text>
      </Pressable>
      {item.quantity ? <Muted style={{ fontFamily: fonts.medium }}>{item.quantity}</Muted> : null}
      <IconButton icon="create-outline" label={`Edit ${item.name}`} size={18} color={c.muted} onPress={onEdit} style={{ marginRight: -space.sm }} />
      <IconButton icon="close" label={`Remove ${item.name}`} size={18} color={c.muted} onPress={onRemove} />
    </Row>
  )
}

function AddItem({ listId }: { listId: number }) {
  const c = useColors()
  const { user } = useIdentity()
  const add = useAddItem(listId, user?.id)
  const [text, setText] = useState('')
  const [debounced, setDebounced] = useState('')
  const input = useRef<React.ComponentRef<typeof TextInput>>(null)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(parseItem(text).name), 150)
    return () => clearTimeout(t)
  }, [text])
  const suggestions = useSuggestions(debounced)
  const submit = (value = text) => {
    if (!value.trim()) return
    add.mutate(parseItem(value))
    haptics.tap()
    setText('')
    input.current?.focus()
  }
  const shown = (suggestions.data ?? []).filter((s) => s !== parseItem(text).name.toLowerCase()).slice(0, 5)
  return (
    <View style={{ gap: space.sm }}>
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            ref={input}
            placeholder="Add an item"
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => submit()}
            submitBehavior="submit"
            // The web version of TextInput ignores submitBehavior. Without
            // this, it blurs the field after each item.
            blurOnSubmit={false}
            returnKeyType="done"
            accessibilityLabel="New item"
            testID="add-item"
          />
        </View>
        <Button label="Add" icon="add" onPress={() => submit()} disabled={!text.trim()} />
      </Row>
      {text.trim() && shown.length > 0 && (
        <ChipRow>
          {shown.map((s) => (
            <Chip key={s} label={s} icon="time-outline" onPress={() => submit(`${parseItem(text).quantity ?? ''} ${s}`)} />
          ))}
        </ChipRow>
      )}
      {add.error && <Muted style={{ color: c.error }}>{add.error.message}</Muted>}
    </View>
  )
}

function ListBody({ listId }: { listId: number }) {
  const c = useColors()
  const list = useShoppingList(listId)
  const toggle = useToggleItem(listId)
  const remove = useRemoveItem(listId)
  const clear = useClearChecked(listId)
  const [editing, setEditing] = useState<ShoppingItem | null>(null)
  const items = list.data?.items ?? []
  const open = items.filter((i) => !i.checked)
  const bought = items.filter((i) => i.checked)

  const group = (rows: ShoppingItem[]) => (
    <View style={{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, overflow: 'hidden' }}>
      {rows.map((item, i) => (
        <View key={item.id} style={i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line } : undefined}>
          <ItemRow
            item={item}
            onToggle={() => {
              haptics.tap()
              toggle.mutate({ id: item.id, checked: !item.checked })
            }}
            onEdit={() => setEditing(item)}
            onRemove={() => remove.mutate(item.id)}
          />
        </View>
      ))}
    </View>
  )

  return (
    <View style={{ gap: space.lg }}>
      <AddItem listId={listId} />
      {list.isPending ? (
        <Loading />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon="basket-outline" title="This list is empty" body="Add the things you need." />
      ) : (
        <>
          {open.length > 0 ? group(open) : <Card><Row><Ionicons name="checkmark-circle" size={20} color={c.done} /><Text>Everything is bought.</Text></Row></Card>}
          {bought.length > 0 && (
            <View style={{ gap: space.sm }}>
              <SectionHeader
                title="Bought"
                count={bought.length}
                action={<Button label="Clear bought" kind="ghost" icon="trash-outline" onPress={() => clear.mutate()} busy={clear.isPending} />}
              />
              {group(bought)}
            </View>
          )}
        </>
      )}
      <EditItem key={editing?.id ?? 'closed'} item={editing} listId={listId} onClose={() => setEditing(null)} />
    </View>
  )
}

export default function ShoppingScreen() {
  const c = useColors()
  const layout = useLayoutClass()
  const lists = useShoppingLists()
  const [selected, setSelected] = useState<number | null>(() => Number(getItem(KEY_LIST)) || null)
  const [editing, setEditing] = useState<ShoppingListSummary | null | undefined>(undefined)

  const all = useMemo(() => lists.data ?? [], [lists.data])
  const current = all.find((l) => l.id === selected) ?? all[0]
  const choose = (id: number) => {
    setSelected(id)
    setItem(KEY_LIST, String(id))
  }

  const listButton = (l: ShoppingListSummary) => {
    const left = l.itemCount - (l.checkedCount ?? 0)
    const active = l.id === current?.id
    if (layout !== 'expanded') return <Chip key={l.id} label={left ? `${l.name} · ${left}` : l.name} color={l.color ?? undefined} selected={active} onPress={() => choose(l.id)} />
    return (
      <Pressable
        key={l.id}
        onPress={() => choose(l.id)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: active ? c.accentSoft : 'transparent' }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: l.color ?? c.accent }} />
        <Text variant="bodyStrong" style={{ flex: 1 }} color={active ? c.accent : c.text}>
          {l.name}
        </Text>
        <Muted>{left || ''}</Muted>
      </Pressable>
    )
  }

  if (lists.isPending) return <Screen><Loading /></Screen>
  if (lists.isError) return <Screen><ErrorState error={lists.error} onRetry={() => lists.refetch()} /></Screen>

  const body = current ? (
    <View style={{ gap: space.md, flex: 1 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="heading">{current.name}</Text>
        <IconButton icon="ellipsis-horizontal" label={`Edit ${current.name}`} onPress={() => setEditing(current)} />
      </Row>
      <ListBody listId={current.id} />
    </View>
  ) : (
    <EmptyState icon="cart-outline" title="No shopping lists yet" action={<Button label="Add a list" icon="add" onPress={() => setEditing(null)} />} />
  )

  return (
    <Screen wide={layout === 'expanded'} refreshing={lists.isRefetching} onRefresh={() => lists.refetch()}>
      {layout === 'expanded' ? (
        <Row style={{ alignItems: 'flex-start', gap: space.xl }}>
          <Card style={{ width: 260, padding: space.sm, gap: 2 }}>
            {all.map(listButton)}
            <Button label="New list" kind="ghost" icon="add" onPress={() => setEditing(null)} />
          </Card>
          <View style={{ flex: 1, maxWidth: 720 }}>{body}</View>
        </Row>
      ) : (
        <>
          {all.length > 0 && (
            <ChipRow>
              {all.map(listButton)}
              <Chip label="New list" icon="add" onPress={() => setEditing(null)} />
            </ChipRow>
          )}
          {body}
        </>
      )}
      <ListForm
        key={editing === undefined ? 'closed' : `list-${editing?.id ?? 'new'}`}
        list={editing}
        onClose={(id) => {
          setEditing(undefined)
          if (id) choose(id)
        }}
      />
    </Screen>
  )
}
