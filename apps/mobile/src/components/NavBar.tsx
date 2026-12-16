import { Ionicons } from '@expo/vector-icons'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { Pressable, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useIdentity } from '@/lib/identity'
import { fonts, radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { Avatar, Text, type IconName } from './ui'

// The navigation for each layout class:
//   compact  (< 600 px)       a tab bar at the bottom
//   medium   (600 to 1023 px) a rail of icons at the left
//   expanded (>= 1024 px)     a side bar with labels at the left

export const NAV_ITEMS: { name: string; label: string; icon: IconName; activeIcon: IconName }[] = [
  { name: 'index', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'chores', label: 'Chores', icon: 'checkmark-circle-outline', activeIcon: 'checkmark-circle' },
  { name: 'shopping', label: 'Shopping', icon: 'cart-outline', activeIcon: 'cart' },
  { name: 'meals', label: 'Meals', icon: 'calendar-outline', activeIcon: 'calendar' },
  { name: 'recipes', label: 'Recipes', icon: 'book-outline', activeIcon: 'book' },
  { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
]

export function NavBar({ state, navigateToTab }: BottomTabBarProps) {
  const c = useColors()
  const insets = useSafeAreaInsets()
  const layout = useLayoutClass()
  const { user, household } = useIdentity()
  const current = state.routes[state.index]?.name

  const go = (name: string) => {
    const route = state.routes.find((r) => r.name === name)
    if (route) navigateToTab(route.key)
  }

  if (layout === 'compact') {
    // Settings opens from the avatar in the header on a phone.
    const items = NAV_ITEMS.filter((i) => i.name !== 'settings')
    return (
      <View
        role="tablist"
        style={{ flexDirection: 'row', backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, space.sm), paddingTop: space.xs }}>
        {items.map((item) => {
          const active = current === item.name
          return (
            <Pressable
              key={item.name}
              role="tab"
              aria-selected={active}
              accessibilityLabel={item.label}
              onPress={() => go(item.name)}
              style={{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: space.xs }}>
              <Ionicons name={active ? item.activeIcon : item.icon} size={24} color={active ? c.accent : c.muted} />
              <Text variant="small" color={active ? c.accent : c.muted} style={{ fontSize: 11, fontFamily: active ? fonts.semibold : fonts.medium }}>
                {item.label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    )
  }

  const expanded = layout === 'expanded'
  return (
    <View
      role="navigation"
      style={{
        width: expanded ? 232 : 80,
        backgroundColor: c.surface,
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: c.line,
        paddingTop: insets.top + space.lg,
        paddingBottom: insets.bottom + space.lg,
        paddingHorizontal: expanded ? space.md : space.sm,
        gap: space.xs,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: expanded ? space.sm : 0, justifyContent: expanded ? 'flex-start' : 'center', marginBottom: space.lg }}>
        <View style={{ width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="home" size={20} color={c.accentInk} />
        </View>
        {expanded && (
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">Tuis</Text>
            <Text variant="small" color={c.muted} numberOfLines={1}>
              {household?.name}
            </Text>
          </View>
        )}
      </View>
      {NAV_ITEMS.map((item) => {
        const active = current === item.name
        return (
          <Pressable
            key={item.name}
            role="link"
            aria-current={active ? 'page' : undefined}
            accessibilityLabel={item.label}
            onPress={() => go(item.name)}
            style={({ hovered }: { hovered?: boolean }) => [
              {
                flexDirection: expanded ? 'row' : 'column',
                alignItems: 'center',
                gap: expanded ? space.md : 2,
                paddingVertical: expanded ? space.sm + 2 : space.sm,
                paddingHorizontal: expanded ? space.md : 0,
                borderRadius: radius.md,
                marginTop: item.name === 'settings' ? 'auto' : 0,
              },
              active ? { backgroundColor: c.accentSoft } : hovered && { backgroundColor: c.surface2 },
            ]}>
            <Ionicons name={active ? item.activeIcon : item.icon} size={expanded ? 20 : 24} color={active ? c.accent : c.textSoft} />
            <Text variant={expanded ? 'bodyStrong' : 'small'} color={active ? c.accent : c.textSoft} style={!expanded ? { fontSize: 11 } : undefined}>
              {item.label}
            </Text>
          </Pressable>
        )
      })}
      {expanded && user && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line }}>
          <Avatar name={user.name} color={user.color} size={28} />
          <Text variant="small" color={c.textSoft}>
            {user.name}
          </Text>
        </View>
      )}
    </View>
  )
}
