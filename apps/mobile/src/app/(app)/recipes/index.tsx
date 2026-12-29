import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useRecipes } from '@/api/hooks'
import type { Recipe } from '@/api/types'
import { RecipeDetail } from '@/components/recipes/RecipeDetail'
import { RecipeFormSheet } from '@/components/recipes/RecipeForm'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Field, Loading, Muted, Row, Screen, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { imageSource, totalTime } from '@/lib/recipes'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

function RecipeCard({ recipe, selected, onPress }: { recipe: Recipe; selected?: boolean; onPress: () => void }) {
  const c = useColors()
  const { connection } = useConnection()
  const image = imageSource(connection, recipe.imageUrl)
  const time = totalTime(recipe)
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={recipe.name}
      style={({ pressed }) => [
        { flexDirection: 'row', gap: space.md, padding: space.sm, borderRadius: radius.lg, backgroundColor: selected ? c.accentSoft : c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
        pressed && { opacity: 0.85 },
      ]}>
      <View style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: c.surface2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {image ? <Image source={image} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Text variant="title" color={c.muted}>{recipe.name.slice(0, 1)}</Text>}
      </View>
      <View style={{ flex: 1, justifyContent: 'center', gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {recipe.name}
        </Text>
        <Muted numberOfLines={1}>{[recipe.category && recipe.category[0].toUpperCase() + recipe.category.slice(1), time ? `${time} min` : null, recipe.servings ? `serves ${recipe.servings}` : null].filter(Boolean).join(' · ')}</Muted>
      </View>
    </Pressable>
  )
}

const CATEGORIES = [null, 'main', 'side', 'dessert'] as const

export default function RecipesScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  const [picked, setSelected] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300)
    return () => clearTimeout(t)
  }, [search])
  const recipes = useRecipes(debounced)
  const list = (recipes.data ?? []).filter((r) => !category || r.category === category)
  const split = layout === 'expanded'
  const selected = picked ?? (split ? (list[0]?.id ?? null) : null)

  const open = (id: number) => (split ? setSelected(id) : router.push({ pathname: '/recipes/[id]', params: { id: String(id) } }, KEEP_MAIN))

  const listView = (
    <>
      <Row>
        <View style={{ flex: 1 }}>
          <Field placeholder="Search recipes" value={search} onChangeText={setSearch} accessibilityLabel="Search recipes" />
        </View>
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-recipe" />
      </Row>
      <ChipRow>
        {CATEGORIES.map((cat) => (
          <Chip key={cat ?? 'all'} label={cat ? cat[0].toUpperCase() + cat.slice(1) : 'All'} selected={category === cat} onPress={() => setCategory(cat)} />
        ))}
      </ChipRow>
      {recipes.isPending ? (
        <Loading />
      ) : recipes.isError ? (
        <ErrorState error={recipes.error} onRetry={() => recipes.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState icon="book-outline" title={search ? 'No recipes match' : 'No recipes yet'} body={search ? undefined : 'Add a recipe, or import one from a web page.'} />
      ) : (
        <View style={layout === 'medium' ? { gap: space.sm, flexDirection: 'row', flexWrap: 'wrap' } : { gap: space.sm }}>
          {list.map((r) => (
            <View key={r.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <RecipeCard recipe={r} selected={split && r.id === selected} onPress={() => open(r.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <RecipeFormSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={(id) => open(id)} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={recipes.isRefetching} onRefresh={() => recipes.refetch()}>
        {listView}
        {form}
      </Screen>
    )
  }

  return (
    <View style={{ flex: 1, flexDirection: 'row' }}>
      <View style={{ width: 380 }}>
        <Screen refreshing={recipes.isRefetching} onRefresh={() => recipes.refetch()}>
          {listView}
        </Screen>
      </View>
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: space.xl, maxWidth: 760, gap: space.lg }}>
          {selected ? <RecipeDetail key={selected} id={selected} onDeleted={() => setSelected(null)} /> : <Muted>Choose a recipe.</Muted>}
        </ScrollView>
      </View>
      {form}
    </View>
  )
}
