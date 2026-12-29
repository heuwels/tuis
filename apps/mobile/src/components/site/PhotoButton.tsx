import * as ImagePicker from 'expo-image-picker'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { useClearBackdrop, useSetBackdrop, type SiteDetail } from '@/api/sites'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Muted } from '@/components/ui'
import { useColors } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

/**
 * Choose the photo from above that Claude traces: a satellite screenshot of
 * the block, or the plan from the sale. Claude or the household places it.
 */
export function PhotoButton({ site }: { site: SiteDetail }) {
  const c = useColors()
  const router = useRouter()
  const set = useSetBackdrop(site.id)
  const clear = useClearBackdrop(site.id)
  const [problem, setProblem] = useState<string | null>(null)

  const choose = async () => {
    setProblem(null)
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64: true })
      const a = result.canceled ? null : result.assets[0]
      if (!a) return
      if (!a.base64) return setProblem('Tuis cannot read this photo.')
      set.mutate({ imageBase64: a.base64 })
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Tuis cannot open your photos.')
    }
  }

  const onRemove = async () => {
    if (await confirm('Remove the photo?', 'The drawing stays. You can bring the photo back from the history.', 'Remove')) clear.mutate()
  }

  const error = problem ?? set.error?.message ?? clear.error?.message
  return (
    <>
      <Button label={site.backdrop ? 'New photo' : 'Add a photo'} kind="secondary" icon="image-outline" onPress={choose} busy={set.isPending} testID="site-photo" />
      {site.backdrop && <Button label="Move the photo" kind="secondary" icon="move-outline" onPress={() => router.push(`/site/photo?id=${site.id}` as Href, KEEP_MAIN)} testID="site-move-photo" />}
      {site.backdrop && <Button label="Remove the photo" kind="ghost" icon="close-outline" onPress={onRemove} busy={clear.isPending} />}
      {error ? (
        <Muted role="alert" style={{ color: c.error }}>
          {error}
        </Muted>
      ) : null}
    </>
  )
}
