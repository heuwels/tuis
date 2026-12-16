import { useQueryClient } from '@tanstack/react-query'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { View } from 'react-native'
import { Avatar, Button, Card, Muted, Row, Screen, Text } from '@/components/ui'
import { resetDemo } from '@/demo/server'
import { useConnection } from '@/lib/connection'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'

export default function SettingsScreen() {
  const c = useColors()
  const router = useRouter()
  const { connection, disconnect } = useConnection()
  const id = useIdentity()
  const queryClient = useQueryClient()

  const leave = async () => {
    await disconnect()
    router.replace('/connect')
  }

  return (
    <Screen>
      <Card>
        <Text variant="label" color={c.muted}>
          YOU
        </Text>
        <Muted>Choose who uses this device. Tuis records who did each chore.</Muted>
        <View style={{ gap: space.xs }}>
          {id.users.map((u) => (
            <Card key={u.id} onPress={() => id.chooseUser(u.id)} accessibilityLabel={u.name} style={{ paddingVertical: space.sm, backgroundColor: u.id === id.user?.id ? c.accentSoft : c.surface }}>
              <Row gap={space.md}>
                <Avatar name={u.name} color={u.color} />
                <Text variant="bodyStrong" style={{ flex: 1 }}>
                  {u.name}
                </Text>
                {u.id === id.user?.id && <Text color={c.accent}>Selected</Text>}
              </Row>
            </Card>
          ))}
        </View>
      </Card>

      {id.households.length > 1 && (
        <Card>
          <Text variant="label" color={c.muted}>
            HOUSEHOLD
          </Text>
          {id.households.map((h) => (
            <Card key={h.id} onPress={() => id.chooseHousehold(h.id)} accessibilityLabel={h.name} style={{ paddingVertical: space.sm, backgroundColor: h.id === id.household?.id ? c.accentSoft : c.surface }}>
              <Text variant="bodyStrong">{h.name}</Text>
            </Card>
          ))}
        </Card>
      )}

      <Card>
        <Text variant="label" color={c.muted}>
          SERVER
        </Text>
        {connection?.mode === 'demo' ? (
          <>
            <Text>You are using the demo. Your changes are not saved.</Text>
            <Button label="Start the demo again" kind="secondary" icon="refresh" onPress={() => { resetDemo(); queryClient.clear(); id.chooseUser(null) }} />
            <Button label="Connect to a server" icon="link-outline" onPress={leave} />
          </>
        ) : (
          <>
            <Text selectable>{connection?.server}</Text>
            <Muted>{connection?.token ? 'This device has its own token. To disconnect it from the server, delete its token in the server Settings.' : 'This browser uses its session on the server.'}</Muted>
            <Button label="Disconnect" kind="secondary" icon="log-out-outline" onPress={leave} testID="disconnect" />
          </>
        )}
      </Card>

      <Muted style={{ textAlign: 'center' }}>{`Tuis ${Constants.expoConfig?.version ?? ''}`}</Muted>
    </Screen>
  )
}
