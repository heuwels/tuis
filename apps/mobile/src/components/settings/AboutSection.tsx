import { useQueryClient } from '@tanstack/react-query'
import Constants from 'expo-constants'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { useSessionStatus, useSettingsApi } from '@/api/settings'
import { Button, Card, Divider, Muted, Row, Text } from '@/components/ui'
import { resetDemo } from '@/demo/server'
import { useConnection } from '@/lib/connection'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'
import { SectionTitle, showError } from './shared'

export const appVersion = () => Constants.expoConfig?.version ?? ''

/** The server, the demo, sign out and the app version. */
export function AboutSection() {
  const c = useColors()
  const router = useRouter()
  const queryClient = useQueryClient()
  const api = useSettingsApi()
  const { connection, disconnect } = useConnection()
  const id = useIdentity()
  const browser = connection?.mode === 'server' && connection.token === null
  const session = useSessionStatus(browser)
  const [signingOut, setSigningOut] = useState(false)

  const leave = async () => {
    await disconnect()
    router.replace('/connect')
  }

  const signOut = async () => {
    setSigningOut(true)
    try {
      await api.session.signOut()
      // The API now answers 401, so the sign-in screen shows.
      await queryClient.resetQueries()
    } catch (e) {
      showError('Tuis cannot sign you out', e)
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Server and app" />
      <Card>
        <Text variant="label" color={c.muted}>
          SERVER
        </Text>
        {connection?.mode === 'demo' ? (
          <>
            <Text>You use the demo. Tuis does not keep your changes.</Text>
            <Button
              label="Start the demo again"
              kind="secondary"
              icon="refresh"
              onPress={() => {
                resetDemo()
                queryClient.clear()
                id.chooseUser(null)
              }}
              testID="reset-demo"
            />
            <Button label="Connect to a server" icon="link-outline" onPress={leave} />
          </>
        ) : (
          <>
            <Text selectable>{connection?.server}</Text>
            <Muted>{connection?.token ? 'This device has its own token. To disconnect it from the server, delete its token in Access tokens in a browser.' : 'This browser uses its session on the server.'}</Muted>
            {browser && session.data?.passwordRequired && <Button label="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} busy={signingOut} testID="sign-out" />}
            <Button label="Disconnect" kind="secondary" icon="close-circle-outline" onPress={leave} testID="disconnect" />
          </>
        )}
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text>App version</Text>
          <Text color={c.muted} selectable>
            {appVersion() || 'Unknown'}
          </Text>
        </Row>
        <Divider />
        <Row style={{ justifyContent: 'space-between' }}>
          <Text>Platform</Text>
          <Text color={c.muted}>{Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'}</Text>
        </Row>
      </Card>
    </View>
  )
}
