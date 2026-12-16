import { useRouter } from 'expo-router'
import type { ReactNode } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useConnection } from '@/lib/connection'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { Avatar, Button, Card, EmptyState, ErrorState, Loading, Muted, Row, Screen, Text } from './ui'

/** Shows the app only after the person and the household are known. */
export function IdentityGate({ children }: { children: ReactNode }) {
  const c = useColors()
  const router = useRouter()
  const { disconnect } = useConnection()
  const id = useIdentity()

  if (id.status === 'ready') return <>{children}</>

  const leave = async () => {
    await disconnect()
    router.replace('/connect')
  }

  let body: ReactNode
  switch (id.status) {
    case 'loading':
      body = <Loading />
      break
    case 'error':
      body = (
        <>
          <ErrorState error={id.error} onRetry={id.retry} />
          <Button label="Connect to a different server" kind="ghost" onPress={leave} />
        </>
      )
      break
    case 'needsSetup':
      body = (
        <EmptyState
          icon="construct-outline"
          title="This server has no people yet"
          body="Open the server in a browser and complete the setup. Then come back."
          action={<Button label="Try again" kind="secondary" onPress={id.retry} />}
        />
      )
      break
    case 'chooseUser':
      body = (
        <>
          <Text variant="title" accessibilityRole="header">
            Who are you?
          </Text>
          <Muted variant="body">Tuis shows your chores first and records who did each one.</Muted>
          {id.users.map((u) => (
            <Card key={u.id} onPress={() => id.chooseUser(u.id)} accessibilityLabel={u.name}>
              <Row gap={space.md}>
                <Avatar name={u.name} color={u.color} size={40} />
                <Text variant="bodyStrong">{u.name}</Text>
              </Row>
            </Card>
          ))}
        </>
      )
      break
    case 'noHousehold':
      body = (
        <EmptyState
          icon="home-outline"
          title={`${id.user?.name ?? 'You'} is not in a household`}
          body="Open the server in a browser. In Settings, add this person to a household."
          action={
            <>
              <Button label="Try again" kind="secondary" onPress={id.retry} />
              <Button label="Choose a different person" kind="ghost" onPress={() => id.chooseUser(null)} />
            </>
          }
        />
      )
      break
    case 'chooseHousehold':
      body = (
        <>
          <Text variant="title" accessibilityRole="header">
            Choose a household
          </Text>
          {id.households.map((h) => (
            <Card key={h.id} onPress={() => id.chooseHousehold(h.id)} accessibilityLabel={h.name}>
              <Text variant="bodyStrong">{h.name}</Text>
            </Card>
          ))}
        </>
      )
      break
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen contentStyle={{ maxWidth: 480, paddingTop: space.xxl }}>{body}</Screen>
    </SafeAreaView>
  )
}
