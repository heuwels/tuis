import * as ImagePicker from 'expo-image-picker'
import { Platform } from 'react-native'
import type { PickedFile } from '@/api/uploads'

/** A browser on a computer has no camera screen, and on a phone its file picker offers the camera. */
export const canTakePhoto = Platform.OS !== 'web'

const picked = (result: ImagePicker.ImagePickerResult): PickedFile | null => {
  const a = result.canceled ? null : result.assets[0]
  return a ? { uri: a.uri, name: a.fileName, type: a.mimeType, file: a.file, base64: a.base64 } : null
}

/** Choose a photo from the library. Null when the person closes it. `base64` is for the demo, which keeps the data. */
export async function choosePhoto(base64 = false): Promise<PickedFile | null> {
  return picked(await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8, base64 }))
}

/** Take a photo with the camera. Null when the person closes it. */
export async function takePhoto(base64 = false): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync()
  if (!permission.granted) throw new Error('Tuis can’t use the camera. Allow it in the settings of your phone.')
  return picked(await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8, base64 }))
}
