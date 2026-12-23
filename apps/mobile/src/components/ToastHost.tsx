import { useSyncExternalStore } from 'react'
import { Pressable, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getToast, hideToast, onToast } from '@/lib/toast'
import { fonts, radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { Text } from './ui'

/** The height of the tab bar on a phone, without the safe area. */
const TAB_BAR = 60

/** Draws the toast above the tab bar. Touches beside it go to the screen. */
export function ToastHost() {
  const c = useColors()
  const insets = useSafeAreaInsets()
  const layout = useLayoutClass()
  const toast = useSyncExternalStore(onToast, getToast, getToast)
  if (!toast) return null
  const { message, action } = toast
  return (
    <View
      style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + space.md + (layout === 'compact' ? TAB_BAR : 0), alignItems: 'center', paddingHorizontal: space.lg, pointerEvents: 'box-none' }}>
      <View
        key={toast.id}
        testID="toast"
        role="status"
        accessibilityLiveRegion="polite"
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, maxWidth: 480, backgroundColor: c.text, borderRadius: radius.md, paddingLeft: space.lg, paddingRight: space.sm }}>
        <Text style={{ flexShrink: 1, paddingVertical: space.md }} color={c.bg} numberOfLines={2}>
          {message}
        </Text>
        {action && (
          <Pressable
            onPress={() => {
              hideToast()
              action.run()
            }}
            accessibilityRole="button"
            style={({ pressed }) => ({ padding: space.md, opacity: pressed ? 0.6 : 1 })}>
            <Text color={c.bg} style={{ fontFamily: fonts.bold, textDecorationLine: 'underline' }}>
              {action.label}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  )
}
