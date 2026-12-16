import { useState } from 'react'
import { View } from 'react-native'
import { useImportRecipe, useSaveRecipe } from '@/api/hooks'
import type { RecipeCategory, RecipeIngredientInput, RecipeWithIngredients, ScrapedRecipe } from '@/api/types'
import { INGREDIENT_UNITS } from '@/api/types'
import { Button, Chip, Field, IconButton, Muted, Row, Sheet, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'

type Line = { name: string; amount: string; unit: string | null; quantity: string | null; section: string }

interface Draft {
  name: string
  description: string
  instructions: string
  prepTime: string
  cookTime: string
  servings: string
  category: RecipeCategory
  imageUrl: string
  ingredients: Line[]
}

const blank: Draft = { name: '', description: '', instructions: '', prepTime: '', cookTime: '', servings: '', category: 'main', imageUrl: '', ingredients: [] }
const line = (): Line => ({ name: '', amount: '', unit: null, quantity: null, section: '' })

function fromRecipe(r: RecipeWithIngredients): Draft {
  return {
    name: r.name,
    description: r.description ?? '',
    instructions: r.instructions ?? '',
    prepTime: r.prepTime ? String(r.prepTime) : '',
    cookTime: r.cookTime ? String(r.cookTime) : '',
    servings: r.servings ? String(r.servings) : '',
    category: (r.category as RecipeCategory) ?? 'main',
    imageUrl: r.imageUrl ?? '',
    ingredients: r.ingredients.map((i) => ({ name: i.name, amount: i.amount == null ? '' : String(i.amount), unit: i.unit, quantity: i.amount == null ? i.quantity : null, section: i.section ?? '' })),
  }
}

function fromScraped(s: ScrapedRecipe): Draft {
  return {
    ...blank,
    name: s.name,
    description: s.description ?? '',
    instructions: s.instructions ?? '',
    prepTime: s.prepTime ? String(s.prepTime) : '',
    cookTime: s.cookTime ? String(s.cookTime) : '',
    servings: s.servings ? String(s.servings) : '',
    imageUrl: s.imageUrl ?? '',
    ingredients: s.ingredients.map((i) => (i.amount != null && i.unit ? { name: i.name, amount: String(i.amount), unit: i.unit, quantity: null, section: '' } : { name: i.name, amount: '', unit: null, quantity: i.raw, section: '' })),
  }
}

const num = (v: string) => (v.trim() && Number.isFinite(Number(v)) ? Number(v) : null)

export function RecipeFormSheet({ open, recipe, onClose, onSaved }: { open: boolean; recipe?: RecipeWithIngredients; onClose: () => void; onSaved?: (id: number) => void }) {
  const c = useColors()
  const save = useSaveRecipe()
  const scrape = useImportRecipe()
  const [draft, setDraft] = useState<Draft>(() => (recipe ? fromRecipe(recipe) : { ...blank, ingredients: [line()] }))
  const [url, setUrl] = useState('')
  const [error, setError] = useState<string | null>(null)

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }))
  const setLine = (i: number, change: Partial<Line>) => setDraft((d) => ({ ...d, ingredients: d.ingredients.map((l, j) => (j === i ? { ...l, ...change } : l)) }))

  const submit = () => {
    if (!draft.name.trim()) {
      setError('Type a name for the recipe.')
      return
    }
    const ingredients: RecipeIngredientInput[] = draft.ingredients
      .filter((l) => l.name.trim())
      .map((l) => ({ name: l.name.trim(), amount: num(l.amount), unit: (num(l.amount) !== null ? l.unit : null) as RecipeIngredientInput['unit'], quantity: l.quantity, section: l.section.trim() || null }))
    save.mutate(
      {
        id: recipe?.id,
        body: {
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          instructions: draft.instructions.trim() || null,
          prepTime: num(draft.prepTime),
          cookTime: num(draft.cookTime),
          servings: num(draft.servings),
          category: draft.category,
          imageUrl: draft.imageUrl.trim() || null,
          ingredients,
        },
      },
      {
        onSuccess: (r) => {
          onSaved?.(r.id)
          onClose()
        },
        onError: (e) => setError(e.message),
      },
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title={recipe ? 'Edit recipe' : 'New recipe'} footer={<Button label={recipe ? 'Save' : 'Add recipe'} onPress={submit} busy={save.isPending} testID="save-recipe" />}>
      {!recipe && (
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted}>
            IMPORT FROM A WEB PAGE
          </Text>
          <Row>
            <View style={{ flex: 1 }}>
              <Field placeholder="https://" value={url} onChangeText={setUrl} autoCapitalize="none" keyboardType="url" accessibilityLabel="Recipe web address" error={scrape.error?.message} />
            </View>
            <Button label="Import" kind="secondary" disabled={!url.trim()} busy={scrape.isPending} onPress={() => scrape.mutate(url.trim(), { onSuccess: (s) => setDraft(fromScraped(s)) })} />
          </Row>
        </View>
      )}
      <Field label="Name" value={draft.name} onChangeText={(v) => set('name', v)} testID="recipe-name" />
      <Field label="Description" value={draft.description} onChangeText={(v) => set('description', v)} multiline />
      <Row style={{ flexWrap: 'wrap' }}>
        {(['main', 'side', 'dessert'] as const).map((cat) => (
          <Chip key={cat} label={cat[0].toUpperCase() + cat.slice(1)} selected={draft.category === cat} onPress={() => set('category', cat)} />
        ))}
      </Row>
      <Row>
        <View style={{ flex: 1 }}>
          <Field label="Prep (min)" value={draft.prepTime} onChangeText={(v) => set('prepTime', v)} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Cook (min)" value={draft.cookTime} onChangeText={(v) => set('cookTime', v)} keyboardType="number-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Serves" value={draft.servings} onChangeText={(v) => set('servings', v)} keyboardType="number-pad" />
        </View>
      </Row>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.textSoft}>
          Ingredients
        </Text>
        {draft.ingredients.map((l, i) => (
          <View key={i} style={{ gap: space.xs, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: c.line }}>
            <Row>
              <View style={{ width: 72 }}>
                <Field placeholder="Qty" value={l.quantity ?? l.amount} onChangeText={(v) => setLine(i, { amount: v, quantity: null })} keyboardType="decimal-pad" accessibilityLabel={`Amount ${i + 1}`} />
              </View>
              <View style={{ flex: 1 }}>
                <Field placeholder="Ingredient" value={l.name} onChangeText={(v) => setLine(i, { name: v })} accessibilityLabel={`Ingredient ${i + 1}`} />
              </View>
              <IconButton icon="close" label={`Remove ingredient ${i + 1}`} onPress={() => set('ingredients', draft.ingredients.filter((_, j) => j !== i))} />
            </Row>
            <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
              {INGREDIENT_UNITS.map((u) => (
                <Chip key={u} label={u} selected={l.unit === u} onPress={() => setLine(i, { unit: l.unit === u ? null : u })} />
              ))}
            </Row>
          </View>
        ))}
        <Button label="Add an ingredient" kind="ghost" icon="add" onPress={() => set('ingredients', [...draft.ingredients, line()])} />
      </View>
      <Field label="Method (one step on each line)" value={draft.instructions} onChangeText={(v) => set('instructions', v)} multiline style={{ minHeight: 160 }} />
      <Field label="Image address" value={draft.imageUrl} onChangeText={(v) => set('imageUrl', v)} autoCapitalize="none" placeholder="https://" />
      {error && <Muted style={{ color: c.error }}>{error}</Muted>}
    </Sheet>
  )
}
