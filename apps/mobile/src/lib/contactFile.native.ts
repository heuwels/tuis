import { File, Paths } from 'expo-file-system'
import { Linking, Platform, Share } from 'react-native'

/**
 * Give a contact file to the phone. The browser of the phone opens the link:
 * Safari shows the contacts with a button to add them, and Android downloads
 * the file and opens it with its contacts app. The app itself never reads or
 * writes the contacts of the phone, so it needs no permission.
 */
export async function openContactFile(url: string, name: string): Promise<void> {
  if (!url.startsWith('data:')) {
    await Linking.openURL(url)
    return
  }
  // The demo has no server, so the file is in the address. Android cannot share a file without one.
  if (Platform.OS !== 'ios') throw new Error('The demo can’t export to Android. Connect Tuis to your server to export contacts.')
  const file = new File(Paths.cache, name)
  file.create({ overwrite: true })
  file.write(decodeURIComponent(url.slice(url.indexOf(',') + 1)))
  await Share.share({ url: file.uri })
}
