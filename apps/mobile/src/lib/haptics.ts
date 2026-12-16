import * as Haptics from 'expo-haptics'
import { Platform } from 'react-native'

// Haptic feedback on iOS and Android. The web has none.
const native = Platform.OS === 'ios' || Platform.OS === 'android'

export const haptics = {
  success: () => native && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}),
  tap: () => native && Haptics.selectionAsync().catch(() => {}),
  warn: () => native && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}),
}
