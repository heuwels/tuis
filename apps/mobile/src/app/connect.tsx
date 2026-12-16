import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { fetchServerInfo, normaliseServer, type ServerInfo } from '@/api/http'
import { Button, Card, Chip, Field, Muted, Row, Screen, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { pairWithServer } from '@/lib/pairing'
import { radius, space, useColors } from '@/lib/theme'

type Method = 'code' | 'password'

export default function ConnectScreen() {
  const c = useColors()
  const router = useRouter()
  const { connect } = useConnection()
  const [address, setAddress] = useState('')
  const [info, setInfo] = useState<{ server: string; info: ServerInfo } | null>(null)
  const [method, setMethod] = useState<Method>('code')
  const [secret, setSecret] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (work: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await work()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tuis cannot connect to the server.')
    } finally {
      setBusy(false)
    }
  }

  const pair = (server: string, credentials: { code?: string; password?: string }) =>
    run(async () => {
      await connect(await pairWithServer(server, credentials))
      router.replace('/')
    })

  const check = () =>
    run(async () => {
      const server = normaliseServer(address)
      const serverInfo = await fetchServerInfo(server)
      if (serverInfo.needsSetup) throw new Error('This server has no household yet. Open it in a browser and complete the setup first.')
      if (!serverInfo.passwordRequired) {
        await connect(await pairWithServer(server, {}))
        router.replace('/')
        return
      }
      setInfo({ server, info: serverInfo })
    })

  const startDemo = () =>
    run(async () => {
      await connect({ mode: 'demo' })
      router.replace('/')
    })

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen contentStyle={{ maxWidth: 480, paddingTop: space.xxl }}>
        <View style={{ alignItems: 'center', gap: space.sm, marginBottom: space.lg }}>
          <View style={{ width: 72, height: 72, borderRadius: radius.lg, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="home" size={36} color={c.accentInk} />
          </View>
          <Text variant="title" accessibilityRole="header">
            Tuis
          </Text>
          <Muted variant="body" style={{ textAlign: 'center' }}>
            Chores, shopping, meals and recipes for your household.
          </Muted>
        </View>

        {!info ? (
          <Card>
            <Text variant="heading">Connect to your server</Text>
            <Muted>Tuis keeps your data on your own server. On the server, open Settings and find Pair a device.</Muted>
            {Platform.OS !== 'web' && <Button label="Scan the pairing code" icon="qr-code-outline" onPress={() => router.push('/scan')} testID="scan" />}
            <Field
              label="Server address"
              placeholder="tuis.example.com or 192.168.1.20:3000"
              value={address}
              onChangeText={setAddress}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              inputMode="url"
              returnKeyType="go"
              onSubmitEditing={check}
              error={error}
              testID="server-address"
            />
            <Button label="Connect" kind={Platform.OS === 'web' ? 'primary' : 'secondary'} onPress={check} busy={busy} disabled={!address.trim()} testID="connect" />
          </Card>
        ) : (
          <Card>
            <Text variant="heading">Pair this device</Text>
            <Muted>{`${info.server} has a password. Type a pairing code from the server's Settings page, or the server password.`}</Muted>
            <Row>
              <Chip label="Pairing code" selected={method === 'code'} onPress={() => setMethod('code')} />
              <Chip label="Password" selected={method === 'password'} onPress={() => setMethod('password')} />
            </Row>
            <Field
              label={method === 'code' ? 'Pairing code' : 'Server password'}
              placeholder={method === 'code' ? 'ABCD-EFGH' : undefined}
              value={secret}
              onChangeText={setSecret}
              autoCapitalize={method === 'code' ? 'characters' : 'none'}
              autoCorrect={false}
              secureTextEntry={method === 'password'}
              returnKeyType="go"
              onSubmitEditing={() => pair(info.server, method === 'code' ? { code: secret } : { password: secret })}
              error={error}
              testID="pair-secret"
            />
            <Button label="Pair" onPress={() => pair(info.server, method === 'code' ? { code: secret } : { password: secret })} busy={busy} disabled={!secret.trim()} testID="pair" />
            <Button label="Use a different server" kind="ghost" onPress={() => { setInfo(null); setSecret(''); setError(null) }} />
          </Card>
        )}

        <Card>
          <Text variant="bodyStrong">No server yet?</Text>
          <Muted>Try Tuis with sample data. Your changes are not saved.</Muted>
          <Button label="Try the demo" kind="secondary" icon="sparkles-outline" onPress={startDemo} testID="demo" />
        </Card>
      </Screen>
    </SafeAreaView>
  )
}
