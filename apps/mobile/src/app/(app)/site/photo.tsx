import { useLocalSearchParams, useRouter, type Href } from 'expo-router'
import { useSite, useSiteDrawing } from '@/api/sites'
import { PhotoEditor } from '@/components/site/PhotoEditor'
import { EmptyState, ErrorState, Loading, Screen } from '@/components/ui'
import { drawingPhoto } from '@/lib/site/placement'

/** Move, scale and turn the photo under the drawing of a site. */
export default function PhotoScreen() {
  const router = useRouter()
  const id = Number(useLocalSearchParams<{ id?: string }>().id) || null
  const site = useSite(id)
  // The drawing holds the photo itself, so that the app needs no other route.
  const withPhoto = useSiteDrawing(id, { backdrop: true })
  const back = () => (router.canGoBack() ? router.back() : router.replace('/site' as Href))

  if (site.isError) return <ErrorState error={site.error} onRetry={() => site.refetch()} />
  if (withPhoto.isError) return <ErrorState error={withPhoto.error} onRetry={() => withPhoto.refetch()} />
  if (id && (!site.data || !withPhoto.data)) return <Loading />
  const photo = withPhoto.data ? drawingPhoto(withPhoto.data.svg) : null
  if (!site.data?.backdrop || !photo) {
    return (
      <Screen>
        <EmptyState icon="image-outline" title="No photo to move" body="Add a photo to the site plan first." />
      </Screen>
    )
  }
  return <PhotoEditor key={site.data.backdrop.key} site={site.data} backdrop={site.data.backdrop} photo={photo} onDone={back} />
}
