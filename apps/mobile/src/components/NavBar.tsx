import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import type { BottomTabBarProps } from 'expo-router/js-tabs'
import { useState } from 'react'
import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { AREAS, GROUP_TITLES, parseClosed, PHONE_TABS, shownAreas, SIDE_GROUPS, type Area, type AreaGroup } from '@/lib/areas'
import { useIdentity } from '@/lib/identity'
import { getItem, setItem } from '@/lib/storage'
import { fonts, radius, space, useColors, useLayoutClass } from '@/lib/theme'
import { Avatar, Text } from './ui'

const KEY_CLOSED = 'tuis:navClosed'

const MORE: Area = { name: 'more', label: 'More', icon: 'grid-outline', activeIcon: 'grid', group: 'app' }

// The navigation for each layout class:
//   compact  (< 600 px)       a tab bar at the bottom
//   medium   (600 to 1023 px) a rail of icons at the left
//   expanded (>= 1024 px)     a side bar with labels at the left

export function NavBar({ state, navigateToTab }: BottomTabBarProps) {
  const c = useColors()
  const insets = useSafeAreaInsets()
  const layout = useLayoutClass()
  const { user, household } = useIdentity()
  const router = useRouter()
  const current = state.routes[state.index]?.name
  const [closed, setClosed] = useState(() => parseClosed(getItem(KEY_CLOSED)))

  const toggle = (group: AreaGroup) => {
    const next = closed.includes(group) ? closed.filter((g) => g !== group) : [...closed, group]
    setClosed(next)
    setItem(KEY_CLOSED, next.join(',') || null)
  }

  const go = (name: string) => {
    // An area with its own pages opens on its main page, not on the last page.
    if (AREAS.some((a) => a.name === name && a.stack)) return router.dismissTo(`/${name}` as Href)
    const route = state.routes.find((r) => r.name === name)
    if (route) navigateToTab(route.key)
  }

  if (layout === 'compact') {
    // The other areas open from the More tab on a phone.
    const items = [...PHONE_TABS, MORE]
    const onTab = PHONE_TABS.some((a) => a.name === current)
    return (
      <View
        role="tablist"
        style={{ flexDirection: 'row', backgroundColor: c.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.line, paddingBottom: Math.max(insets.bottom, space.sm), paddingTop: space.xs }}>
        {items.map((item) => {
          const active = item === MORE ? !onTab : current === item.name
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
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }} showsVerticalScrollIndicator={false}>
        {SIDE_GROUPS.map((group) => (
          <View key={group} style={{ gap: 2, marginBottom: space.sm }}>
            {expanded ? (
              <GroupHeading title={GROUP_TITLES[group]} open={!closed.includes(group)} onPress={() => toggle(group)} />
            ) : (
              group !== 'daily' && <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginHorizontal: space.sm, marginBottom: space.sm }} />
            )}
            {shownAreas(group, expanded && closed.includes(group), current).map((item) => (
              <NavLink key={item.name} item={item} active={current === item.name} expanded={expanded} onPress={() => go(item.name)} />
            ))}
          </View>
        ))}
      </ScrollView>
      {AREAS.filter((a) => a.group === 'app').map((item) => (
        <NavLink key={item.name} item={item} active={current === item.name} expanded={expanded} onPress={() => go(item.name)} />
      ))}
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

/** The name of a group in the side bar. Press it to close or open the group. */
function GroupHeading({ title, open, onPress }: { title: string; open: boolean; onPress: () => void }) {
  const c = useColors()
  return (
    <Pressable
      role="button"
      aria-expanded={open}
      accessibilityLabel={title}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.md },
        hovered && { backgroundColor: c.surface2 },
      ]}>
      <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }}>
        {title}
      </Text>
      <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={14} color={c.muted} />
    </Pressable>
  )
}

function NavLink({ item, active, expanded, onPress }: { item: Area; active: boolean; expanded: boolean; onPress: () => void }) {
  const c = useColors()
  return (
    <Pressable
      role="link"
      aria-current={active ? 'page' : undefined}
      accessibilityLabel={item.label}
      onPress={onPress}
      style={({ hovered }: { hovered?: boolean }) => [
        {
          flexDirection: expanded ? 'row' : 'column',
          alignItems: 'center',
          gap: expanded ? space.md : 2,
          paddingVertical: expanded ? 6 : space.sm,
          paddingHorizontal: expanded ? space.md : 0,
          borderRadius: radius.md,
        },
        active ? { backgroundColor: c.accentSoft } : hovered && { backgroundColor: c.surface2 },
      ]}>
      <Ionicons name={active ? item.activeIcon : item.icon} size={expanded ? 20 : 22} color={active ? c.accent : c.textSoft} />
      <Text variant={expanded ? 'bodyStrong' : 'small'} color={active ? c.accent : c.textSoft} style={!expanded ? { fontSize: 10 } : undefined} numberOfLines={1}>
        {item.label}
      </Text>
    </Pressable>
  )
}
