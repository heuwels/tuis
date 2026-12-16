import { useKeepAwake } from 'expo-keep-awake'
import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRecipe } from '@/api/hooks'
import { Button, Checkbox, ErrorState, IconButton, Loading, Muted, ProgressBar, Row, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { scaledQuantity, steps } from '@/lib/recipes'
import { MAX_WIDTH, space, useColors } from '@/lib/theme'

/** Cook mode: one step at a time, large text, and the screen stays on. */
export default function CookScreen() {
  useKeepAwake()
  const c = useColors()
  const router = useRouter()
  const params = useLocalSearchParams<{ id: string; scale?: string }>()
  const scale = Number(params.scale) || 1
  const recipe = useRecipe(Number(params.id))
  const [step, setStep] = useState(-1) // -1 is the ingredient list.
  const [got, setGot] = useState<Set<number>>(new Set())
  const list = steps(recipe.data?.instructions ?? null)
  const last = list.length - 1

  const go = (to: number) => {
    haptics.tap()
    setStep(Math.max(-1, Math.min(last, to)))
  }

  useEffect(() => {
    if (Platform.OS !== 'web') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') setStep((s) => Math.min(last, s + 1))
      if (e.key === 'ArrowLeft') setStep((s) => Math.max(-1, s - 1))
      if (e.key === 'Escape') router.back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [last, router])

  const close = () => (router.canGoBack() ? router.back() : router.replace('/recipes'))

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Row style={{ justifyContent: 'space-between', paddingHorizontal: space.md }}>
        <IconButton icon="close" label="Close cook mode" onPress={close} />
        <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {recipe.data?.name ?? ''}
        </Text>
        <View style={{ width: 40 }} />
      </Row>
      <View style={{ paddingHorizontal: space.lg }}>
        <ProgressBar value={list.length ? (step + 1) / (list.length) : 0} />
      </View>
      {recipe.isPending ? (
        <Loading />
      ) : recipe.isError ? (
        <View style={{ padding: space.lg }}>
          <ErrorState error={recipe.error} onRetry={() => recipe.refetch()} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: space.xl, gap: space.lg, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>
          {step === -1 ? (
            <>
              <Text variant="label" color={c.muted}>
                {`INGREDIENTS${scale !== 1 ? ` · ${scale}×` : ''}`}
              </Text>
              {recipe.data.ingredients.map((ing) => (
                <Row key={ing.id} style={{ gap: space.md }}>
                  <Checkbox
                    checked={got.has(ing.id)}
                    label={ing.name}
                    onPress={() =>
                      setGot((s) => {
                        const next = new Set(s)
                        if (next.has(ing.id)) next.delete(ing.id)
                        else next.add(ing.id)
                        return next
                      })
                    }
                  />
                  <Text style={{ flex: 1, fontSize: 20, lineHeight: 28, color: got.has(ing.id) ? c.muted : c.text }}>{`${scaledQuantity(ing, scale)} ${ing.name}`.trim()}</Text>
                </Row>
              ))}
            </>
          ) : (
            <>
              <Text variant="label" color={c.muted}>{`STEP ${step + 1} OF ${list.length}`}</Text>
              <Text style={{ fontSize: 28, lineHeight: 38 }}>{list[step]}</Text>
            </>
          )}
          {list.length === 0 && step === -1 && <Muted>This recipe has no method.</Muted>}
        </ScrollView>
      )}
      <Row style={{ padding: space.lg, gap: space.md, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>
        <Button label="Back" kind="secondary" icon="chevron-back" style={{ flex: 1 }} disabled={step === -1} onPress={() => go(step - 1)} />
        {step < last ? (
          <Button label={step === -1 ? 'Start' : 'Next'} icon="chevron-forward" style={{ flex: 2 }} onPress={() => go(step + 1)} testID="cook-next" />
        ) : (
          <Button label="Done" icon="checkmark" style={{ flex: 2 }} onPress={() => { haptics.success(); close() }} />
        )}
      </Row>
    </SafeAreaView>
  )
}
