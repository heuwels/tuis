import { useMutation } from '@tanstack/react-query'
import { Image } from 'expo-image'
import { useState } from 'react'
import { View } from 'react-native'
import { useImportRecipe, useSaveRecipe } from '@/api/hooks'
import type { RecipeCategory, RecipeIngredientInput, RecipeWithIngredients, ScrapedRecipe } from '@/api/types'
import { INGREDIENT_UNITS } from '@/api/types'
import { storedImageSource, uploadFile, type PickedFile } from '@/api/uploads'
import { Button, Chip, Field, IconButton, Muted, Row, Sheet, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { canTakePhoto, choosePhoto, takePhoto } from '@/lib/photos'
import { blankStep, dayLabel, PREP_DAY_CHOICES, stepsToSend, type StepDraft } from '@/lib/prepSteps'
import { radius, space, useColors } from '@/lib/theme'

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
  steps: StepDraft[]
}

const blank: Draft = { name: '', description: '', instructions: '', prepTime: '', cookTime: '', servings: '', category: 'main', imageUrl: '', ingredients: [], steps: [] }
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
    steps: (r.reminders ?? []).map((s) => ({ text: s.text, daysBefore: s.daysBefore, time: s.time })),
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

const isWebAddress = (v: string) => /^https?:\/\//i.test(v.trim())

/** The photo of the recipe: choose a photo to upload, or type the address of an image. */
function PhotoPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const c = useColors()
  const { connection } = useConnection()
  const upload = useMutation({ mutationFn: (file: PickedFile) => uploadFile(connection, file, { category: 'recipes' }) })
  const [problem, setProblem] = useState<string | null>(null)
  const preview = storedImageSource(connection, value.trim())

  const demo = connection?.mode === 'demo'
  const choose = (pick: () => Promise<PickedFile | null>) => async () => {
    setProblem(null)
    try {
      const file = await pick()
      if (file) upload.mutate(file, { onSuccess: (r) => onChange(r.key) })
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Tuis cannot open your photos.')
    }
  }

  const error = problem ?? upload.error?.message
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.textSoft}>
        Photo
      </Text>
      {preview ? (
        <Image source={preview} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: c.surface2 }} contentFit="cover" accessibilityLabel="Recipe photo" />
      ) : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button label={value ? 'Choose a different photo' : 'Choose a photo'} kind="secondary" icon="image-outline" busy={upload.isPending} onPress={choose(() => choosePhoto(demo))} testID="recipe-photo" />
        {canTakePhoto ? <Button label="Take a photo" kind="secondary" icon="camera-outline" disabled={upload.isPending} onPress={choose(() => takePhoto(demo))} /> : null}
        {value ? <Button label="Remove the photo" kind="ghost" icon="trash-outline" onPress={() => onChange('')} /> : null}
      </Row>
      <Field
        label="Or type an image address"
        value={isWebAddress(value) || !value ? value : ''}
        onChangeText={onChange}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://"
        accessibilityLabel="Image address"
      />
      {error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {error}
        </Muted>
      ) : null}
    </View>
  )
}

/** The prep steps: each one becomes a reminder when the recipe is on the meal plan. */
function PrepSteps({ steps, onChange }: { steps: StepDraft[]; onChange: (steps: StepDraft[]) => void }) {
  const c = useColors()
  const setStep = (i: number, change: Partial<StepDraft>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...change } : s)))
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.textSoft}>
        Prep reminders
      </Text>
      <Muted>When this recipe is on the meal plan, the Tuis app reminds you of each step. For example: take the beef out of the freezer, the day before at 18:00.</Muted>
      {steps.map((s, i) => (
        <View key={i} style={{ gap: space.xs, paddingBottom: space.sm, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <Row>
            <View style={{ flex: 1 }}>
              <Field placeholder="Take the beef out of the freezer" value={s.text} onChangeText={(v) => setStep(i, { text: v })} accessibilityLabel={`Prep step ${i + 1}`} maxLength={200} testID={`prep-step-${i}`} />
            </View>
            <View style={{ width: 84 }}>
              <Field placeholder="18:00" value={s.time} onChangeText={(v) => setStep(i, { time: v })} keyboardType="numbers-and-punctuation" accessibilityLabel={`Time of prep step ${i + 1}`} maxLength={5} testID={`prep-time-${i}`} />
            </View>
            <IconButton icon="close" label={`Remove prep step ${i + 1}`} onPress={() => onChange(steps.filter((_, j) => j !== i))} />
          </Row>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {PREP_DAY_CHOICES.map((d) => (
              <Chip key={d} label={dayLabel(d)} selected={s.daysBefore === d} onPress={() => setStep(i, { daysBefore: d })} />
            ))}
          </Row>
        </View>
      ))}
      {steps.length < 10 && <Button label="Add a prep step" kind="ghost" icon="alarm-outline" onPress={() => onChange([...steps, blankStep()])} testID="add-prep-step" />}
    </View>
  )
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
    const prep = stepsToSend(draft.steps)
    if ('error' in prep) {
      setError(prep.error)
      return
    }
    // A recipe from a server older than the prep steps has no steps to keep
    // or replace. Send steps only when the server sent them, or when the
    // person added some.
    const sendSteps = !recipe || recipe.reminders !== undefined || prep.reminders.length > 0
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
          ...(sendSteps ? { reminders: prep.reminders } : {}),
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
      <PhotoPicker value={draft.imageUrl} onChange={(v) => set('imageUrl', v)} />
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
      <PrepSteps steps={draft.steps} onChange={(steps) => set('steps', steps)} />
      <Field label="Method (one step on each line)" value={draft.instructions} onChangeText={(v) => set('instructions', v)} multiline style={{ minHeight: 160 }} />
      {error && <Muted style={{ color: c.error }}>{error}</Muted>}
    </Sheet>
  )
}
