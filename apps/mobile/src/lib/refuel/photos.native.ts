// The photos of a fill-up on iOS and Android. The camera puts a photo in the
// cache, which the system can empty. keepPhoto copies it into the documents of
// the app until the server has it. The queue stores only the file name,
// because the folder of an iOS app moves at each update.
import { requireOptionalNativeModule } from 'expo'
import { Directory, File, Paths } from 'expo-file-system'

interface TuisNative {
  recognizeText: (uri: string) => Promise<string[]>
  takeQuickAction: () => string | null
  addListener: (event: 'onQuickAction', listener: () => void) => { remove: () => void }
}

// See modules/tuis-native. It is missing in Expo Go and in an old build.
const native = requireOptionalNativeModule<TuisNative>('TuisNative')

export const photosSupported = true

/** The lines of text in a photo. The phone reads them, not a server. */
export async function readText(uri: string): Promise<string[]> {
  try {
    return (await native?.recognizeText(uri)) ?? []
  } catch {
    return []
  }
}

const folder = () => new Directory(Paths.document, 'refuel')

export async function keepPhoto(uri: string): Promise<string> {
  const dir = folder()
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`
  await new File(uri).copy(new File(dir, name))
  return name
}

/** The address of a kept photo, or null if it is gone. */
export function photoUri(file: string): string | null {
  const photo = new File(folder(), file)
  return photo.exists ? photo.uri : null
}

export function dropPhoto(file: string): void {
  try {
    const photo = new File(folder(), file)
    if (photo.exists) photo.delete()
  } catch {
    // The file stays. It does no harm.
  }
}

/** The link of the quick action that opened the app, one time. */
export const takeQuickAction = (): string | null => native?.takeQuickAction() ?? null

export function onQuickAction(listener: () => void): () => void {
  const sub = native?.addListener('onQuickAction', listener)
  return () => sub?.remove()
}
