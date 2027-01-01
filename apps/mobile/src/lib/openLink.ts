import * as WebBrowser from 'expo-web-browser'
import { Platform } from 'react-native'

/**
 * Open a file of the server in a browser: a new tab on the web, and a browser
 * page over the app on a phone. `getUrl` asks the server for the address.
 */
export async function openLink(getUrl: () => Promise<string>): Promise<void> {
  // A browser blocks a window that opens after a wait, so open it first.
  const tab = Platform.OS === 'web' ? window.open('', '_blank') : null
  try {
    const url = await getUrl()
    if (Platform.OS !== 'web') await WebBrowser.openBrowserAsync(url)
    else if (tab) tab.location.href = url
    else window.location.assign(url)
  } catch (error) {
    tab?.close()
    throw error
  }
}
