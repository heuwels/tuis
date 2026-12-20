import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { useDeleteRecipe, useRecipe } from '@/api/hooks'
import { RECIPE_DETAIL_SCALE_OPTIONS } from '@/api/types'
import { storedImageSource } from '@/api/uploads'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Chip, ErrorState, Loading, Muted, Row, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { scaledQuantity, sections, steps, totalTime } from '@/lib/recipes'
import { describeStep } from '@/lib/prepSteps'
import { radius, space, useColors } from '@/lib/theme'
import { RecipeFormSheet } from './RecipeForm'

export function RecipeDetail({ id, onDeleted }: { id: number; onDeleted?: () => void }) {
  const c = useColors()
  const router = useRouter()
  const { connection } = useConnection()
  const recipe = useRecipe(id)
  const remove = useDeleteRecipe()
  const [scale, setScale] = useState(1)
  const [editing, setEditing] = useState(false)

  if (recipe.isPending) return <Loading />
  if (recipe.isError) return <ErrorState error={recipe.error} onRetry={() => recipe.refetch()} />
  const r = recipe.data
  const image = storedImageSource(connection, r.imageUrl)
  const list = steps(r.instructions)
  const servings = r.servings ? r.servings * scale : null

  return (
    <View style={{ gap: space.lg }}>
      {image && <Image source={image} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: radius.lg, backgroundColor: c.surface2 }} contentFit="cover" accessibilityLabel={r.name} />}
      <View style={{ gap: space.xs }}>
        <Text variant="title" accessibilityRole="header">
          {r.name}
        </Text>
        {r.description ? <Muted variant="body">{r.description}</Muted> : null}
      </View>
      <Row style={{ flexWrap: 'wrap', gap: space.lg }}>
        {r.prepTime ? <Muted>{`Prep ${r.prepTime} min`}</Muted> : null}
        {r.cookTime ? <Muted>{`Cook ${r.cookTime} min`}</Muted> : null}
        {totalTime(r) > 0 && r.prepTime && r.cookTime ? <Muted>{`Total ${totalTime(r)} min`}</Muted> : null}
        {servings ? <Muted>{`Serves ${Number.isInteger(servings) ? servings : servings.toFixed(1)}`}</Muted> : null}
      </Row>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button label="Cook" icon="flame-outline" onPress={() => router.push({ pathname: '/cook/[id]', params: { id: String(r.id), scale: String(scale) } })} testID="cook" />
        <Button label="Plan" kind="secondary" icon="calendar-outline" onPress={() => router.navigate('/meals')} />
        <Button label="Edit" kind="secondary" icon="create-outline" onPress={() => setEditing(true)} />
        <Button
          label="Delete"
          kind="ghost"
          icon="trash-outline"
          onPress={async () => {
            if (await confirm(`Delete "${r.name}"?`, 'Meals that use it stay in the plan with no recipe.', 'Delete')) remove.mutate(r.id, { onSuccess: onDeleted })
          }}
        />
      </Row>

      <View style={{ gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Text variant="heading">Ingredients</Text>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {RECIPE_DETAIL_SCALE_OPTIONS.map((s) => (
              <Chip key={s} label={`${s}×`} selected={scale === s} onPress={() => setScale(s)} />
            ))}
          </Row>
        </Row>
        {r.ingredients.length === 0 && <Muted>No ingredients.</Muted>}
        {sections(r.ingredients).map((s, i) => (
          <View key={i} style={{ gap: space.xs }}>
            {s.title && (
              <Text variant="label" color={c.muted} style={{ marginTop: space.sm }}>
                {s.title.toUpperCase()}
              </Text>
            )}
            {s.items.map((ing) => (
              <Row key={ing.id} style={{ alignItems: 'flex-start', paddingVertical: 4 }}>
                <Ionicons name="ellipse" size={6} color={c.accent} style={{ marginTop: 8 }} />
                <Text style={{ flex: 1 }}>
                  <Text variant="bodyStrong">{scaledQuantity(ing, scale)}</Text>
                  {scaledQuantity(ing, scale) ? ' ' : ''}
                  {ing.name}
                </Text>
              </Row>
            ))}
          </View>
        ))}
      </View>

      {(r.reminders?.length ?? 0) > 0 && (
        <View style={{ gap: space.sm }} testID="recipe-prep-reminders">
          <Text variant="heading">Prep reminders</Text>
          {r.reminders!.map((step) => (
            <Row key={step.id} style={{ alignItems: 'flex-start' }}>
              <Ionicons name="alarm-outline" size={18} color={c.accent} style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text>{step.text}</Text>
                <Muted>{describeStep(step)}</Muted>
              </View>
            </Row>
          ))}
        </View>
      )}

      {list.length > 0 && (
        <View style={{ gap: space.md }}>
          <Text variant="heading">Method</Text>
          {list.map((step, i) => (
            <Row key={i} style={{ alignItems: 'flex-start', gap: space.md }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Text variant="small" color={c.accent}>
                  {i + 1}
                </Text>
              </View>
              <Text style={{ flex: 1 }}>{step}</Text>
            </Row>
          ))}
        </View>
      )}
      <RecipeFormSheet key={editing ? 'edit' : 'closed'} open={editing} recipe={r} onClose={() => setEditing(false)} />
    </View>
  )
}
