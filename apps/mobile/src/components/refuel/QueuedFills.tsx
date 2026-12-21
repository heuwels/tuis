import { useState } from 'react'
import { View } from 'react-native'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Divider, IconButton, Muted, Row, Text } from '@/components/ui'
import { km, longDate } from '@/components/vehicles/logic'
import { dropPhoto } from '@/lib/refuel/photos'
import { removeFill } from '@/lib/refuel/queue'
import { useFuelQueue } from '@/lib/refuel/useRefuel'
import { useColors } from '@/lib/theme'

/** The fill-ups that the server does not have yet. It shows nothing when there are none. */
export function QueuedFills() {
  const c = useColors()
  const { fills, send } = useFuelQueue()
  const [busy, setBusy] = useState(false)
  if (fills.length === 0) return null
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {fills.length === 1 ? '1 fill-up is only on this device' : `${fills.length} fill-ups are only on this device`}
        </Text>
        <Button
          label="Send now"
          kind="secondary"
          icon="cloud-upload-outline"
          busy={busy}
          onPress={() => {
            setBusy(true)
            void send().finally(() => setBusy(false))
          }}
        />
      </Row>
      {fills.map((f) => (
        <View key={f.clientId}>
          <Divider />
          <Row>
            <View style={{ flex: 1 }}>
              <Text>{`${f.vehicleName} · ${longDate(f.body.date)}`}</Text>
              <Muted>{`${f.body.litres.toFixed(2)} L · ${km(f.body.odometer)}`}</Muted>
              {f.error ? (
                <Text variant="small" color={c.error}>
                  {f.error}
                </Text>
              ) : (
                <Muted>Tuis sends it when it can reach the server.</Muted>
              )}
            </View>
            <IconButton
              icon="trash-outline"
              label={`Delete the fill-up of ${longDate(f.body.date)}`}
              color={c.muted}
              onPress={async () => {
                if (!(await confirm('Delete this fill-up?', 'The server does not have it. You cannot undo this.', 'Delete'))) return
                await removeFill(f.clientId)
                f.photos.forEach((p) => dropPhoto(p.file))
              }}
            />
          </Row>
        </View>
      ))}
    </Card>
  )
}
