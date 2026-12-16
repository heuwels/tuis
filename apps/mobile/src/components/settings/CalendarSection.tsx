import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Platform, View } from 'react-native'
import { useCalendarStatus, useDisconnectCalendar, useSyncCalendar, useUpdateCalendar, type CalendarSyncResult } from '@/api/settings'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, Card, Chip, Divider, ErrorState, Loading, Muted, Row, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { space, useColors } from '@/lib/theme'
import { BrowserOnly, Notice, SectionTitle, errorText, showError, useBrowserAccess } from './shared'

/** True when the app runs in a browser on the Tuis server itself. Then the Google sign-in can come back to it. */
function useSameOriginServer(): string | null {
  const { connection } = useConnection()
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null
  if (connection?.mode !== 'server' || connection.token !== null) return null
  return connection.server === window.location.origin ? connection.server : null
}

/** Check that the server can start the Google sign-in, then go there. The server answers 503 when it has no Google client. */
async function startGoogleSignIn(server: string): Promise<string | null> {
  const url = `${server}/api/auth/google`
  try {
    const res = await fetch(url, { redirect: 'manual', credentials: 'same-origin' })
    if (res.type !== 'opaqueredirect' && !res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null
      return body?.error ?? `The server sent an error (${res.status}).`
    }
  } catch {
    // Go to the page. The browser shows the problem.
  }
  window.location.assign(url)
  return null
}

function Line({ title, body, children }: { title: string; body: string; children?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }} gap={space.md}>
      <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Muted>{body}</Muted>
      </View>
      {children}
    </Row>
  )
}

function SyncSummary({ result }: { result: CalendarSyncResult }) {
  const lines = [result.created > 0 && `Tuis added ${result.created} events.`, result.updated > 0 && `Tuis changed ${result.updated} events.`, result.deleted > 0 && `Tuis removed ${result.deleted} events.`].filter(Boolean) as string[]
  if (lines.length === 0 && result.errors.length === 0) lines.push('The calendar is up to date.')
  if (result.errors.length > 0) lines.push(`${result.errors.length} errors: ${result.errors.slice(0, 3).join(' ')}`)
  return <Notice tone={result.errors.length > 0 ? 'error' : 'success'} icon={result.errors.length > 0 ? 'warning-outline' : 'checkmark-circle-outline'} title="Sync complete" body={lines.join(' ')} />
}

/** The Google Calendar connection of the server. Chores that repeat each fortnight or less often go into the calendar. */
export function CalendarSection({ result }: { result?: string }) {
  const c = useColors()
  const access = useBrowserAccess()
  const sameOrigin = useSameOriginServer()
  const [showCalendars, setShowCalendars] = useState(false)
  const status = useCalendarStatus(showCalendars, access.allowed)
  const update = useUpdateCalendar()
  const disconnect = useDisconnectCalendar()
  const sync = useSyncCalendar()
  const [connectError, setConnectError] = useState<string | null>(null)
  const [connecting, setConnecting] = useState(false)

  const connect = async () => {
    if (!sameOrigin) return
    setConnecting(true)
    setConnectError(await startGoogleSignIn(sameOrigin))
    setConnecting(false)
  }

  const onDisconnect = async () => {
    const ok = await confirm('Disconnect Google Calendar?', 'Tuis removes all the chore events that it put in the calendar.', 'Disconnect')
    if (!ok) return
    try {
      await disconnect.mutateAsync()
      sync.reset()
    } catch (e) {
      showError('Tuis cannot disconnect Google Calendar', e)
    }
  }

  const change = (body: { syncEnabled?: boolean; calendarId?: string }) =>
    update.mutate(body, { onError: (e) => showError('Tuis cannot change the calendar settings', e) })

  const data = status.data
  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Google Calendar" body="Put the due dates of chores that repeat each fortnight, month, quarter or year into a Google calendar." />
      {result === 'connected' && <Notice tone="success" icon="checkmark-circle-outline" body="Google Calendar is connected." />}
      {result === 'error' && <Notice tone="error" icon="warning-outline" body="Tuis cannot connect Google Calendar. Try again." />}
      {!access.allowed ? (
        <BrowserOnly access={access} what="connect Google Calendar" />
      ) : status.isPending ? (
        <Loading />
      ) : status.isError ? (
        <ErrorState error={status.error} onRetry={() => status.refetch()} />
      ) : !data?.connected ? (
        <Card style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.md }}>
          <Row gap={space.xs}>
            <Ionicons name="close-circle-outline" size={18} color={c.muted} />
            <Text color={c.muted}>Not connected</Text>
          </Row>
          {sameOrigin ? (
            <Button label="Connect Google Calendar" icon="calendar-outline" onPress={connect} busy={connecting} testID="connect-calendar" />
          ) : (
            <Muted style={{ textAlign: 'center' }}>Open the Tuis web app in a browser on the server to connect Google Calendar. The Google sign-in must come back to that page.</Muted>
          )}
          {connectError && (
            <Text color={c.error} role="alert" style={{ textAlign: 'center' }}>
              {`Tuis cannot start the Google sign-in. ${connectError}`}
            </Text>
          )}
        </Card>
      ) : (
        <Card style={{ gap: space.md }}>
          <Row gap={space.sm}>
            <Ionicons name="checkmark-circle" size={20} color={c.done} />
            <Text style={{ flex: 1 }}>
              {'Connected as '}
              <Text variant="bodyStrong">{data.email}</Text>
            </Text>
          </Row>
          <Divider />
          <Line title="Calendar" body="The calendar that gets the chore events.">
            {!data.calendars && <Button label="Change" kind="secondary" onPress={() => setShowCalendars(true)} busy={showCalendars && status.isFetching} />}
          </Line>
          {data.calendars ? (
            data.calendars.length === 0 ? (
              <Muted>Tuis cannot find a calendar that it can write to.</Muted>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} role="radiogroup" aria-label="Calendar">
                {data.calendars.map((cal) => (
                  <Chip key={cal.id} label={cal.primary ? `${cal.summary} (main)` : cal.summary} selected={(data.calendarId || 'primary') === cal.id || (data.calendarId === 'primary' && !!cal.primary)} onPress={() => change({ calendarId: cal.id })} />
                ))}
              </View>
            )
          ) : (
            <Muted>{data.calendarId && data.calendarId !== 'primary' ? data.calendarId : 'The main calendar'}</Muted>
          )}
          <Divider />
          <Line title="Automatic sync" body="Tuis changes the calendar when a chore changes.">
            <Button label={data.syncEnabled ? 'On' : 'Off'} kind={data.syncEnabled ? 'primary' : 'secondary'} onPress={() => change({ syncEnabled: !data.syncEnabled })} busy={update.isPending} testID="toggle-sync" />
          </Line>
          <Divider />
          <Line title="Chore events" body={`${data.eventCount ?? 0} chores are in the calendar.`}>
            <Button label="Sync now" kind="secondary" icon="sync-outline" onPress={() => sync.mutate()} busy={sync.isPending} testID="sync-now" />
          </Line>
          {sync.data && <SyncSummary result={sync.data} />}
          {sync.isError && <Notice tone="error" icon="warning-outline" body={`Tuis cannot sync the calendar. ${errorText(sync.error)}`} />}
          <Divider />
          <Button label="Disconnect" kind="danger" icon="unlink-outline" onPress={onDisconnect} busy={disconnect.isPending} />
        </Card>
      )}
    </View>
  )
}
