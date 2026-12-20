import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Linking, Platform, View } from 'react-native'
import { fetchServerInfo } from '@/api/http'
import { useCreateToken } from '@/api/settings'
import { Button, Card, Loading, Muted, Text } from '@/components/ui'
import { useConnection } from '@/lib/connection'
import { todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { useHouseholdId } from '@/lib/identity'
import { radius, space, useColors } from '@/lib/theme'
import { BrowserOnly, Notice, SectionTitle, showError, useBrowserAccess } from './shared'
import { copyText } from './TokensSection'

/** The scopes of a feed token: it can read the areas in the feed, and it can change nothing. */
export const FEED_SCOPES = ['tasks:read', 'meals:read', 'recipes:read', 'vehicles:read', 'appliances:read']

export function feedUrl(server: string, householdId: number, token?: string | null) {
  const url = `${server.replace(/\/$/, '')}/api/households/${householdId}/calendar.ics`
  return token ? `${url}?token=${encodeURIComponent(token)}` : url
}

/** A calendar app opens a webcal:// link as a new subscription. */
export const webcalUrl = (url: string) => url.replace(/^https?:\/\//, 'webcal://')

function FeedLink({ url }: { url: string }) {
  const c = useColors()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    if (await copyText(url)) {
      setCopied(true)
      haptics.success()
    }
  }
  const subscribe = () => Linking.openURL(webcalUrl(url)).catch((e) => showError('Tuis could not open the calendar', e))
  return (
    <Card>
      <View style={{ backgroundColor: c.surface2, borderRadius: radius.md, padding: space.md }}>
        <Text selectable style={{ fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 13 }} testID="feed-url">
          {url}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button label="Add to my calendar" icon="calendar-outline" onPress={() => void subscribe()} testID="feed-subscribe" />
        <Button label={copied ? (Platform.OS === 'web' ? 'Copied' : 'Shared') : Platform.OS === 'web' ? 'Copy the link' : 'Share the link'} icon={copied ? 'checkmark' : Platform.OS === 'web' ? 'copy-outline' : 'share-outline'} kind="secondary" onPress={() => void copy()} testID="feed-copy" />
      </View>
      <Muted>In another calendar app, add a calendar by subscription and paste the link. Google Calendar reads the feed from the servers of Google, so it can use the link only if the internet can reach your Tuis server.</Muted>
    </Card>
  )
}

/** The calendar feed: meals, prep steps, chores and house dates in any calendar app. */
export function CalendarFeedSection() {
  const { connection } = useConnection()
  const householdId = useHouseholdId()
  const access = useBrowserAccess()
  const create = useCreateToken()
  const [token, setToken] = useState<string | null>(null)
  const server = connection?.mode === 'server' ? connection.server : null
  const info = useQuery({ queryKey: ['server-info', server], queryFn: () => fetchServerInfo(server!), enabled: !!server })

  const intro = (
    <SectionTitle title="Calendar feed" body="See the meals, the prep steps, the chores and the rego dates in your calendar app. The calendar shows the next 60 days and updates about each hour. It only reads Tuis: a change in the calendar does not change Tuis." />
  )

  if (!server) {
    return (
      <View style={{ gap: space.lg }}>
        {intro}
        <Notice icon="sparkles-outline" body="The demo has no calendar feed. Connect to your Tuis server to use it." />
      </View>
    )
  }
  if (info.isPending) return <Loading />

  const makeLink = async () => {
    try {
      const created = await create.mutateAsync({ name: `Calendar feed ${todayIso()}`, scopes: FEED_SCOPES })
      setToken(created.token)
    } catch (error) {
      showError('Tuis could not make the feed link', error)
    }
  }

  const needsToken = info.data?.passwordRequired ?? true
  return (
    <View style={{ gap: space.lg }}>
      {intro}
      {!needsToken && (
        <>
          <FeedLink url={feedUrl(server, householdId)} />
          <Muted>Your server has no password, so the link needs no token. Anyone who can reach the server can read the feed, as they can read the rest of Tuis.</Muted>
        </>
      )}
      {needsToken && token && (
        <>
          <Notice tone="success" icon="key-outline" title="Copy the link now" body="The link holds a new token that can only read. Tuis does not show it again. To stop the feed, delete the token in Access tokens." />
          <FeedLink url={feedUrl(server, householdId, token)} />
        </>
      )}
      {needsToken && !token && (access.allowed ? (
        <Card>
          <Text>Your server has a password. A calendar app cannot sign in, so the link holds a token that can only read.</Text>
          <Button label="Make the feed link" icon="link-outline" busy={create.isPending} onPress={() => void makeLink()} testID="feed-make" />
        </Card>
      ) : (
        <BrowserOnly access={access} what="make the feed link" />
      ))}
    </View>
  )
}
