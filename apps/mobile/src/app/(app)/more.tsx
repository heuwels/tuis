import { Ionicons } from '@expo/vector-icons'
import { useRouter, type Href } from 'expo-router'
import { Pressable, View } from 'react-native'
import { Card, Row, Screen, Text } from '@/components/ui'
import { GROUP_TITLES, MORE_AREAS, type AreaGroup } from '@/lib/areas'
import { space, useColors } from '@/lib/theme'

// On a phone, the areas that have no tab open from here.
export default function MoreScreen() {
  const c = useColors()
  const router = useRouter()
  const groups: AreaGroup[] = ['daily', 'house', 'app']
  return (
    <Screen>
      {groups.map((group) => (
        <View key={group} style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }}>
            {GROUP_TITLES[group]}
          </Text>
          <Card style={{ paddingVertical: space.xs, gap: 0 }}>
            {MORE_AREAS.filter((a) => a.group === group).map((a, i) => (
              <Pressable key={a.name} role="link" accessibilityLabel={a.label} onPress={() => router.dismissTo(`/${a.name}` as Href)} style={i > 0 ? { borderTopWidth: 1, borderTopColor: c.line } : undefined}>
                <Row gap={space.md} style={{ paddingVertical: space.md }}>
                  <Ionicons name={a.icon} size={22} color={c.accent} />
                  <Text variant="bodyStrong" style={{ flex: 1 }}>
                    {a.label}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={c.muted} />
                </Row>
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  )
}
