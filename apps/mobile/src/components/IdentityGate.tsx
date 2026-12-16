import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ApiError } from '@/api/http'
import { HouseholdNameSheet } from '@/components/settings/HouseholdsSection'
import { PersonBadge } from '@/components/settings/shared'
import { SetupWizard } from '@/components/setup/SetupWizard'
import { SignIn } from '@/components/setup/SignIn'
import { useConnection } from '@/lib/connection'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { Button, Card, EmptyState, ErrorState, Loading, Muted, Row, Screen, Text } from './ui'

/** Shows the app only after the person and the household are known. */
export function IdentityGate({ children }: { children: ReactNode }) {
  const c = useColors()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { connection, disconnect } = useConnection()
  const id = useIdentity()
  // The setup wizard stays open until it is complete, also when the list of people changes under it.
  const [inSetup, setInSetup] = useState(false)
  const [creatingHousehold, setCreatingHousehold] = useState(false)

  if (id.status === 'ready' && !inSetup) return <>{children}</>

  const leave = async () => {
    await disconnect()
    router.replace('/connect')
  }

  const finishSetup = async (userId: number, householdId: number) => {
    await queryClient.invalidateQueries({ queryKey: ['users'] })
    id.chooseUser(userId)
    id.chooseHousehold(householdId)
    await queryClient.invalidateQueries()
    setInSetup(false)
  }

  // A browser on a server with a password: the API answers 401 until the person signs in.
  const browserSession = connection?.mode === 'server' && connection.token === null
  const needsSignIn = id.status === 'error' && browserSession && id.error instanceof ApiError && id.error.status === 401

  let body: ReactNode
  if (inSetup || id.status === 'needsSetup') {
    body = <SetupWizard onBegin={() => setInSetup(true)} onDone={finishSetup} />
  } else if (needsSignIn) {
    body = <SignIn server={connection.server} />
  } else {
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
                  <PersonBadge name={u.name} color={u.color} size={40} />
                  <Text variant="bodyStrong">{u.name}</Text>
                </Row>
              </Card>
            ))}
          </>
        )
        break
      case 'noHousehold':
        body = (
          <>
            <EmptyState
              icon="home-outline"
              title={`${id.user?.name ?? 'You'} is not in a household`}
              body="Make a new household, or ask a person in a household to add you in Settings."
              action={
                <>
                  <Button label="Make a household" icon="add" onPress={() => setCreatingHousehold(true)} testID="gate-new-household" />
                  <Button label="Try again" kind="secondary" onPress={id.retry} />
                  <Button label="Choose a different person" kind="ghost" onPress={() => id.chooseUser(null)} />
                </>
              }
            />
            <HouseholdNameSheet key={creatingHousehold ? 'open' : 'closed'} open={creatingHousehold} household={null} onClose={() => setCreatingHousehold(false)} onCreated={(hid) => id.chooseHousehold(hid)} />
          </>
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
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen contentStyle={{ maxWidth: 480, paddingTop: space.xxl }}>{body}</Screen>
    </SafeAreaView>
  )
}
