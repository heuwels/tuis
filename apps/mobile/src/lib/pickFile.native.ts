import { File } from 'expo-file-system'
import type { PickedFile } from '@/api/uploads'

/** Open the file picker of the phone. Null when the person closes it. */
export async function pickFile(types: string[]): Promise<PickedFile | null> {
  const { canceled, result } = await File.pickFileAsync({ mimeTypes: types })
  if (canceled || !result) return null
  return { uri: result.uri, name: result.name, type: result.type || null }
}
