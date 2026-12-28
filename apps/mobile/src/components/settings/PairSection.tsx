import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { isLocalServer } from '@/api/http'
import { useStartPairing } from '@/api/settings'
import { formatPairingCode, pairingUrl, secondsLeft } from './logic'
import type { PairStartResponse } from '@/api/types'
import { Button, Card, Muted, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { fonts, space, useColors } from '@/lib/theme'
import { QrCode } from './QrCode'
import { BrowserOnly, Notice, SectionTitle, errorText, useBrowserAccess } from './shared'

/** The current time, updated each second. */
function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

/** Make a one-time code and show it as a QR code for the Tuis app on a phone or tablet. */
export function PairSection() {
  const c = useColors()
  const access = useBrowserAccess()
  const { connection } = useConnection()
  const start = useStartPairing()
  const [pairing, setPairing] = useState<PairStartResponse | null>(null)
  const now = useNow(pairing !== null)
  const server = connection?.mode === 'server' ? connection.server : ''
  const remaining = pairing ? secondsLeft(pairing.expiresAt, now) : 0
  const expired = pairing !== null && remaining === 0

  const make = async () => {
    try {
      setPairing(await start.mutateAsync())
    } catch {
      // The error shows below.
    }
  }

  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Pair a device" body="Connect the Tuis app on a phone or tablet. Scan the code with the app, or type the server address and the code. Each code works one time, for 10 minutes. Paired devices show in Access tokens, where you can remove them." />
      {!access.allowed ? (
        <BrowserOnly access={access} what="pair a device" />
      ) : (
        <Card style={{ alignItems: 'center', gap: space.md, paddingVertical: space.xl }}>
          {pairing && !expired ? (
            <View style={{ alignItems: 'center', gap: space.md }} testID="pairing-code">
              <QrCode value={pairingUrl(server, pairing.code)} label="QR code to pair a device" />
              <Text style={{ fontFamily: fonts.semibold, fontSize: 28, letterSpacing: 4 }} selectable accessibilityLabel={`Code ${pairing.code.split('').join(' ')}`}>
                {formatPairingCode(pairing.code)}
              </Text>
              <Muted selectable>{`Server: ${server}`}</Muted>
              {isLocalServer(server) && (
                <Notice tone="info" icon="home-outline" body="This code works only on your home network. To use Tuis away from home, open Tuis at an address that works there, such as its Tailscale address. Then make a new code." />
              )}
              <Text variant="small" color={remaining < 60 ? c.late : c.muted} aria-live="polite">{`The code expires in ${clock(remaining)}`}</Text>
              <Button label="Make a new code" kind="ghost" icon="refresh" onPress={make} busy={start.isPending} />
            </View>
          ) : (
            <>
              {expired && <Muted>The code expired.</Muted>}
              <Button label={expired ? 'Make a new code' : 'Show a pairing code'} icon={expired ? 'refresh' : 'qr-code-outline'} onPress={make} busy={start.isPending} testID="show-pairing-code" />
            </>
          )}
        </Card>
      )}
      {start.isError && <Notice tone="error" icon="warning-outline" body={`Tuis cannot make a pairing code. ${errorText(start.error)}`} />}
    </View>
  )
}
