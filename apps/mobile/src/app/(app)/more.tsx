import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { Pressable, StyleSheet, View } from 'react-native'
import { Screen, Text } from '@/components/ui'
import { GROUP_TITLES, MORE_AREAS, type AreaGroup } from '@/lib/areas'
import { fonts, radius, space, useColors } from '@/lib/theme'

const GROUPS = Object.keys(GROUP_TITLES) as AreaGroup[]
/** Four tiles in a row, so that each group is one row and the screen needs no scroll on most phones. */
const COLUMNS = 4

// On a phone, the areas that have no tab open from here.
export default function MoreScreen() {
  const c = useColors()
  const router = useRouter()
  return (
    <Screen>
      {GROUPS.map((group) => (
        <View key={group} style={{ gap: space.sm }} role="group" aria-label={GROUP_TITLES[group]}>
          <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }}>
            {GROUP_TITLES[group]}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs, rowGap: space.sm }}>
            {MORE_AREAS.filter((a) => a.group === group).map((a) => (
              <View key={a.name} style={{ width: `${100 / COLUMNS}%`, paddingHorizontal: space.xs }}>
                <Pressable
                  role="link"
                  accessibilityLabel={a.label}
                  onPress={() => router.dismissTo(`/${a.name}` as Href)}
                  style={({ pressed }) => [
                    { minHeight: 76, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.lg, backgroundColor: c.surface, borderWidth: StyleSheet.hairlineWidth, borderColor: c.line },
                    pressed && { backgroundColor: c.surface2 },
                  ]}>
                  <Ionicons name={a.icon} size={24} color={c.accent} />
                  <Text variant="small" style={{ fontSize: 12, fontFamily: fonts.medium }} numberOfLines={1}>
                    {a.label}
                  </Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  )
}
