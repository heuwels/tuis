import { useLocalSearchParams, useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { Button, ErrorState, Loading, Muted, Screen, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { pairWithServer } from '@/lib/pairing'

/** Opens from a scanned QR code, or from a tuis://pair link. */
export default function PairScreen() {
  const router = useRouter()
  const { connect } = useConnection()
  const { server, code } = useLocalSearchParams<{ server?: string; code?: string }>()
  const [error, setError] = useState<unknown>(null)
  const started = useRef(false)

  const run = () => {
    if (!server || !code) {
      setError(new Error('The pairing link has no server address or no code.'))
      return
    }
    setError(null)
    pairWithServer(server, { code })
      .then((connection) => connect(connection))
      .then(() => router.replace('/'))
      .catch(setError)
  }

  useEffect(() => {
    if (started.current) return
    started.current = true
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <Screen>
      <Text variant="heading">{error ? 'Tuis could not pair' : 'Pairing'}</Text>
      {server && <Muted variant="body">{server}</Muted>}
      {error ? (
        <>
          <ErrorState error={error} />
          <Button label="Scan again" onPress={() => router.replace('/scan')} />
          <Button label="Type the address" kind="ghost" onPress={() => router.replace('/connect')} />
        </>
      ) : (
        <Loading label="Pairing" />
      )}
    </Screen>
  )
}
