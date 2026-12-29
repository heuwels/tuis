import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useAddItems, useMealIngredients, useMeals, useRecipes, useRemoveMeal, useSaveMeal, useShoppingLists } from '@/api/hooks'
import type { MealPlanEntry, MealSlot } from '@/api/types'
import { MEAL_PLAN_SCALE_OPTIONS, MEAL_SLOTS } from '@/api/types'
import { Button, Card, Checkbox, Chip, ErrorState, Field, IconButton, Loading, Muted, Row, Screen, Sheet, Text } from '@/components/ui'
import { addDays, shortDate, todayIso, weekFrom, weekdayName } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

const SLOT_LABEL: Record<string, string> = { side: 'Side', main: 'Main', dessert: 'Dessert' }

type Editing = { date: string; slot: MealSlot; meal?: MealPlanEntry }

function MealPicker({ editing, onClose }: { editing: Editing | null; onClose: () => void }) {
  const c = useColors()
  const router = useRouter()
  const save = useSaveMeal()
  const remove = useRemoveMeal()
  const [search, setSearch] = useState('')
  const [slot, setSlot] = useState<MealSlot>(editing?.slot ?? 'main')
  const [scale, setScale] = useState(editing?.meal?.servingsMultiplier ?? 1)
  const [custom, setCustom] = useState(editing?.meal?.customMeal ?? '')
  const notes = editing?.meal?.notes ?? ''
  const recipes = useRecipes(search)

  if (!editing) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>
  const done = () => {
    haptics.success()
    onClose()
  }
  const pick = (recipeId: number) => save.mutate({ date: editing.date, body: { slot, recipeId, servingsMultiplier: scale, notes: notes || null } }, { onSuccess: done })
  const saveCustom = () => custom.trim() && save.mutate({ date: editing.date, body: { slot, customMeal: custom.trim(), notes: notes || null } }, { onSuccess: done })

  return (
    <Sheet
      open
      onClose={onClose}
      title={`${weekdayName(editing.date)} ${shortDate(editing.date).split(' ').slice(1).join(' ')}`}
      footer={
        editing.meal ? (
          <Row>
            {editing.meal.recipeId && (
              <Button
                label="Open recipe"
                kind="secondary"
                icon="book-outline"
                style={{ flex: 1 }}
                onPress={() => {
                  onClose()
                  router.navigate({ pathname: '/recipes/[id]', params: { id: String(editing.meal!.recipeId) } }, KEEP_MAIN)
                }}
              />
            )}
            <Button label="Remove meal" kind="ghost" icon="trash-outline" style={{ flex: 1 }} onPress={() => remove.mutate({ date: editing.date, slot: editing.slot }, { onSuccess: onClose })} />
          </Row>
        ) : undefined
      }>
      <Row style={{ flexWrap: 'wrap' }}>
        {MEAL_SLOTS.map((s) => (
          <Chip key={s} label={SLOT_LABEL[s]} selected={slot === s} onPress={() => setSlot(s)} />
        ))}
      </Row>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          A MEAL WITHOUT A RECIPE
        </Text>
        <Row>
          <View style={{ flex: 1 }}>
            <Field placeholder="Takeaway, leftovers…" value={custom} onChangeText={setCustom} onSubmitEditing={saveCustom} accessibilityLabel="Meal name" />
          </View>
          <Button label="Save" kind="secondary" onPress={saveCustom} disabled={!custom.trim()} />
        </Row>
      </View>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          OR CHOOSE A RECIPE
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {MEAL_PLAN_SCALE_OPTIONS.map((s) => (
            <Chip key={s} label={`${s}×`} selected={scale === s} onPress={() => setScale(s)} />
          ))}
        </Row>
        <Field placeholder="Search recipes" value={search} onChangeText={setSearch} accessibilityLabel="Search recipes" />
        {recipes.isPending ? (
          <Loading />
        ) : (
          (recipes.data ?? []).map((r) => (
            <Card key={r.id} onPress={() => pick(r.id)} accessibilityLabel={`Plan ${r.name}`} style={{ paddingVertical: space.md }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{r.name}</Text>
                  <Muted>{[r.category, r.prepTime || r.cookTime ? `${(r.prepTime ?? 0) + (r.cookTime ?? 0)} min` : null].filter(Boolean).join(' · ')}</Muted>
                </View>
                {editing.meal?.recipeId === r.id && <Ionicons name="checkmark" size={20} color={c.accent} />}
              </Row>
            </Card>
          ))
        )}
      </View>
      {save.error && <Muted style={{ color: c.error }}>{save.error.message}</Muted>}
    </Sheet>
  )
}

function ShoppingSheet({ open, start, end, onClose }: { open: boolean; start: string; end: string; onClose: () => void }) {
  const c = useColors()
  const ingredients = useMealIngredients(start, end, open)
  const lists = useShoppingLists()
  const addItems = useAddItems()
  // null means the default choice: every ingredient that is not on a list yet.
  const [picked, setChosen] = useState<Set<number> | null>(null)
  const [pickedList, setListId] = useState<number | null>(null)
  const rows = useMemo(() => ingredients.data?.ingredients ?? [], [ingredients.data])
  const onList = useMemo(() => new Set(ingredients.data?.onList ?? []), [ingredients.data])
  const chosen = picked ?? new Set(rows.map((r, i) => (onList.has(r.name.toLowerCase()) ? -1 : i)).filter((i) => i >= 0))
  const listId = pickedList ?? lists.data?.[0]?.id ?? null

  const toggle = (i: number) => setChosen(() => {
    const s = chosen
    const next = new Set(s)
    if (next.has(i)) next.delete(i)
    else next.add(i)
    return next
  })
  const submit = () =>
    listId &&
    addItems.mutate(
      { listId, items: [...chosen].map((i) => ({ name: rows[i].name, quantity: rows[i].displayQuantity || null })) },
      {
        onSuccess: () => {
          haptics.success()
          onClose()
        },
      },
    )

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add to shopping"
      footer={<Button label={`Add ${chosen.size} items`} icon="cart-outline" onPress={submit} disabled={!chosen.size || !listId} busy={addItems.isPending} />}>
      <Muted>{`Ingredients for the meals from ${shortDate(start)} to ${shortDate(end)}.`}</Muted>
      <Row style={{ flexWrap: 'wrap' }}>
        {(lists.data ?? []).map((l) => (
          <Chip key={l.id} label={l.name} color={l.color ?? undefined} selected={listId === l.id} onPress={() => setListId(l.id)} />
        ))}
      </Row>
      {ingredients.isPending ? (
        <Loading />
      ) : ingredients.isError ? (
        <ErrorState error={ingredients.error} onRetry={() => ingredients.refetch()} />
      ) : rows.length === 0 ? (
        <Muted>The planned meals have no recipe ingredients.</Muted>
      ) : (
        <>
          <Row>
            <Chip label="Select all" onPress={() => setChosen(new Set(rows.map((_, i) => i)))} />
            <Chip label="Select none" onPress={() => setChosen(new Set())} />
          </Row>
          {rows.map((r, i) => (
            <Row key={`${r.name}-${i}`} style={{ gap: space.md }}>
              <Checkbox checked={chosen.has(i)} onPress={() => toggle(i)} label={r.name} />
              <Text style={{ flex: 1 }} onPress={() => toggle(i)}>
                {r.name}
              </Text>
              {onList.has(r.name.toLowerCase()) && <Chip label="On a list" />}
              <Muted>{r.displayQuantity}</Muted>
            </Row>
          ))}
        </>
      )}
      {addItems.error && <Muted style={{ color: c.error }}>{addItems.error.message}</Muted>}
    </Sheet>
  )
}

function MealSlotView({ meal, onPress }: { meal: MealPlanEntry; onPress: () => void }) {
  const c = useColors()
  const time = (meal.recipePrepTime ?? 0) + (meal.recipeCookTime ?? 0)
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [{ padding: space.sm, borderRadius: radius.sm, backgroundColor: c.accentSoft, gap: 2 }, pressed && { opacity: 0.8 }]}>
      <Text variant="label" color={c.accent} style={{ fontSize: 11, textTransform: 'uppercase' }}>
        {SLOT_LABEL[meal.slot] ?? meal.slot}
        {meal.servingsMultiplier && meal.servingsMultiplier !== 1 ? ` · ${meal.servingsMultiplier}×` : ''}
      </Text>
      <Text variant="bodyStrong" numberOfLines={2}>
        {meal.recipeName ?? meal.customMeal ?? 'Meal'}
      </Text>
      {time > 0 && <Muted>{`${time} min`}</Muted>}
      {meal.notes ? <Muted numberOfLines={1}>{meal.notes}</Muted> : null}
    </Pressable>
  )
}

export default function MealsScreen() {
  const c = useColors()
  const layout = useLayoutClass()
  const today = todayIso()
  const [start, setStart] = useState(today)
  const days = weekFrom(start)
  const end = days[6]
  const meals = useMeals(start, end)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [shopping, setShopping] = useState(false)

  const byDay = useMemo(() => {
    const map = new Map<string, MealPlanEntry[]>()
    for (const m of meals.data ?? []) map.set(m.date, [...(map.get(m.date) ?? []), m])
    for (const list of map.values()) list.sort((a, b) => MEAL_SLOTS.indexOf(a.slot as MealSlot) - MEAL_SLOTS.indexOf(b.slot as MealSlot))
    return map
  }, [meals.data])

  const grid = layout === 'expanded'
  const day = (date: string) => {
    const planned = byDay.get(date) ?? []
    const free = MEAL_SLOTS.find((s) => !planned.some((m) => m.slot === s))
    const isToday = date === today
    return (
      <View
        key={date}
        style={[
          { backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: isToday ? 2 : StyleSheet.hairlineWidth, borderColor: isToday ? c.accent : c.line, padding: space.md, gap: space.sm },
          grid ? { flex: 1, minHeight: 220 } : null,
        ]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Text variant="bodyStrong" color={isToday ? c.accent : c.text}>
              {isToday ? 'Today' : weekdayName(date)}
            </Text>
            <Muted>{shortDate(date).split(' ').slice(1).join(' ')}</Muted>
          </View>
          {!grid && free && <IconButton icon="add" label={`Add a meal on ${weekdayName(date)}`} onPress={() => setEditing({ date, slot: free })} color={c.accent} />}
        </Row>
        {planned.map((m) => (
          <MealSlotView key={m.id} meal={m} onPress={() => setEditing({ date, slot: m.slot as MealSlot, meal: m })} />
        ))}
        {planned.length === 0 && !grid && <Muted>Nothing planned.</Muted>}
        {grid && free && (
          <Pressable onPress={() => setEditing({ date, slot: free })} accessibilityRole="button" accessibilityLabel={`Add a meal on ${weekdayName(date)}`} style={{ marginTop: 'auto', alignItems: 'center', padding: space.sm, borderRadius: radius.sm, borderWidth: 1, borderStyle: 'dashed', borderColor: c.line }}>
            <Ionicons name="add" size={18} color={c.muted} />
          </Pressable>
        )}
      </View>
    )
  }

  return (
    <Screen wide={grid} refreshing={meals.isRefetching} onRefresh={() => meals.refetch()}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Row>
          <IconButton icon="chevron-back" label="Previous week" onPress={() => setStart(addDays(start, -7))} />
          <Text variant="bodyStrong">{`${shortDate(start)} – ${shortDate(end)}`}</Text>
          <IconButton icon="chevron-forward" label="Next week" onPress={() => setStart(addDays(start, 7))} />
          {start !== today && <Chip label="Today" onPress={() => setStart(today)} />}
        </Row>
        <Button label="Add to shopping" kind="secondary" icon="cart-outline" onPress={() => setShopping(true)} />
      </Row>
      {meals.isError && <ErrorState error={meals.error} onRetry={() => meals.refetch()} />}
      {meals.isPending ? <Loading /> : grid ? <Row style={{ alignItems: 'stretch', gap: space.sm }}>{days.map(day)}</Row> : days.map(day)}
      <MealPicker key={editing ? `${editing.date}-${editing.slot}` : 'closed'} editing={editing} onClose={() => setEditing(null)} />
      <ShoppingSheet key={shopping ? `open-${start}` : 'closed'} open={shopping} start={start} end={end} onClose={() => setShopping(false)} />
    </Screen>
  )
}
