import { useState } from 'react'
import { View } from 'react-native'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Divider, IconButton, Muted, Row, Text } from '@/components/ui'
import { money } from '@/components/quotes/money'
import { km, longDate } from '@/components/vehicles/logic'
import { dropPhoto } from '@/lib/refuel/photos'
import { knownCars, type Car } from '@/lib/refuel/cars'
import { moveFill, removeFill, type QueuedFill } from '@/lib/refuel/queue'
import { useFuelQueue } from '@/lib/refuel/useRefuel'
import { showToast } from '@/lib/toast'
import { useColors } from '@/lib/theme'

/** The vehicle of a fill on this server. The ID can be different on a different server. */
const sameCar = (f: QueuedFill, cars: Car[]) => cars.find((c) => c.name === f.vehicleName)

/** The fill-ups that the server does not have yet. It shows nothing when there are none. */
export function QueuedFills() {
  const c = useColors()
  const { fills: here, elsewhere, server, send } = useFuelQueue()
  const fills = [...here, ...elsewhere]
  const cars = knownCars(server ?? '')
  const [busy, setBusy] = useState(false)
  if (fills.length === 0) return null
  const move = async (f: QueuedFill, vehicleId: number) => {
    if (!(await confirm('Send this fill-up to this server?', `It was saved for ${f.server}. Tuis adds it to ${f.vehicleName} on ${server}.`, 'Send'))) return
    await moveFill(f, server!, vehicleId)
    await send()
  }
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
            void send()
              .then((sent) => {
                if (sent === 0) showToast('Tuis could not send the fill-up. It is still on this device.')
              })
              .finally(() => setBusy(false))
          }}
        />
      </Row>
      {fills.map((f) => (
        <View key={f.clientId}>
          <Divider />
          <Row>
            <View style={{ flex: 1 }}>
              <Text>{`${f.vehicleName} · ${longDate(f.body.date)}`}</Text>
              <Muted>{`${f.body.litres.toFixed(2)} L · ${money(f.body.costTotal, true)} · ${km(f.body.odometer)}`}</Muted>
              {f.server !== server ? (
                <>
                  <Muted>{`This fill-up is for ${f.server}.`}</Muted>
                  {sameCar(f, cars) && <Button label="Send to this server" kind="ghost" onPress={() => void move(f, sameCar(f, cars)!.id)} />}
                </>
              ) : f.error ? (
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
