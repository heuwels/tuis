import { useState } from 'react'
import { View } from 'react-native'
import type { ShoppingListSummary } from '@/api/types'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Divider, Muted, Row, Text } from '@/components/ui'
import { discardChanges, getWaiting, moveChanges, retryRefused, type Change } from '@/lib/offline/changes'
import { useSendChanges } from '@/lib/offline/useShopping'
import { useWaitingChanges } from '@/lib/offline/useWaitingChanges'
import { useColors } from '@/lib/theme'
import { showToast } from '@/lib/toast'

const count = (n: number) => (n === 1 ? '1 change' : `${n} changes`)

/** Says which shopping changes are only on this device. It shows nothing when all is well. */
export function WaitingChanges({ lists, noServer }: { lists: ShoppingListSummary[]; noServer: boolean }) {
  const c = useColors()
  const { server, changes, elsewhere, state } = useWaitingChanges()
  const send = useSendChanges()
  const [busy, setBusy] = useState(false)
  const refused = changes.filter((ch) => ch.error)
  const waiting = changes.length - refused.length
  const offline = noServer || (state !== 'ok' && waiting > 0)
  if (!offline && refused.length === 0 && elsewhere.length === 0) return null

  const sendNow = async () => {
    setBusy(true)
    try {
      await send()
      if (getWaiting().changes.some((ch) => ch.server === server && !ch.error)) showToast('Tuis could not send the changes. They’re still on this device.')
    } finally {
      setBusy(false)
    }
  }
  const discard = async (gone: Change[]) => {
    if (await confirm(`Delete ${count(gone.length)}?`, 'Your server doesn’t have them. You can’t undo this.', 'Delete')) await discardChanges(gone)
  }

  return (
    <Card>
      {offline && (
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{state === 'notAllowed' ? 'Your server didn’t accept this device' : 'Tuis can’t reach your server'}</Text>
            <Muted>
              {waiting === 0
                ? 'You can still use your lists. They may be out of date.'
                : state === 'notAllowed'
                  ? `${count(waiting)} saved on this device. Pair it again in Settings to send ${waiting === 1 ? 'it' : 'them'}.`
                  : `${count(waiting)} saved on this device. Tuis will send ${waiting === 1 ? 'it' : 'them'} when it’s back online.`}
            </Muted>
          </View>
          {waiting > 0 && <Button label="Send now" kind="secondary" icon="cloud-upload-outline" busy={busy} onPress={() => void sendNow()} />}
        </Row>
      )}
      {refused.length > 0 && (
        <View>
          {offline && <Divider />}
          <Text variant="bodyStrong">{`Your server didn’t accept ${count(refused.length)}`}</Text>
          {refused.map((ch) => (
            <Text key={ch.id} variant="small" color={c.error}>
              {[ch.name, lists.find((l) => l.id === ch.listId)?.name, ch.error].filter(Boolean).join(' · ')}
            </Text>
          ))}
          <Row>
            <Button label="Try again" kind="secondary" busy={busy} onPress={() => void retryRefused(server).then(sendNow)} />
            <Button label="Delete" kind="ghost" icon="trash-outline" onPress={() => void discard(refused)} />
          </Row>
        </View>
      )}
      {elsewhere.length > 0 && (
        <View>
          {(offline || refused.length > 0) && <Divider />}
          <Text variant="bodyStrong">{`${count(elsewhere.length)} saved for a different address`}</Text>
          <Muted>{`${[...new Set(elsewhere.map((ch) => ch.server))].join(', ')}. If this is the same server, you can send ${elsewhere.length === 1 ? 'it' : 'them'} here.`}</Muted>
          <Row>
            <Button label="Send to this server" kind="secondary" busy={busy} onPress={() => void moveChanges(elsewhere, server).then(sendNow)} />
            <Button label="Delete" kind="ghost" icon="trash-outline" onPress={() => void discard(elsewhere)} />
          </Row>
        </View>
      )}
    </Card>
  )
}
