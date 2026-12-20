import { View } from 'react-native'
import { useRestoreSite, useSiteHistory } from '@/api/sites'
import { confirm } from '@/components/chores/ChoreSheets'
import { Button, ErrorState, Loading, Muted, Row, Sheet, Text } from '@/components/ui'
import { space, useColors } from '@/lib/theme'

function when(stamp: string | null): string {
  if (!stamp) return ''
  const d = new Date(stamp.includes('T') ? stamp : `${stamp.replace(' ', 'T')}Z`)
  return Number.isNaN(d.getTime()) ? stamp : d.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** The copies of the site before each change. Undo puts one back. */
export function HistorySheet({ siteId, open, onClose }: { siteId: number; open: boolean; onClose: () => void }) {
  const c = useColors()
  const history = useSiteHistory(siteId, open)
  const restore = useRestoreSite(siteId)

  const undo = async (id: number, reason: string) => {
    if (await confirm('Put the site back?', `The site goes back to how it was before "${reason}". Tuis keeps the current site in the history, so you can undo this too.`, 'Put back')) {
      restore.mutate(id, { onSuccess: onClose })
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="History of the site">
      {history.isPending ? (
        <Loading />
      ) : history.isError ? (
        <ErrorState error={history.error} onRetry={() => history.refetch()} />
      ) : history.data.length === 0 ? (
        <Muted>No changes yet. Tuis keeps a copy of the site before each change.</Muted>
      ) : (
        <View style={{ gap: space.md }}>
          <Muted>Each line is a copy of the site before a change.</Muted>
          {history.data.map((h) => (
            <Row key={h.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text>{`Before: ${h.reason}`}</Text>
                <Muted>{[when(h.createdAt), `${h.features} features`].filter(Boolean).join(' · ')}</Muted>
              </View>
              <Button label="Put back" kind="secondary" onPress={() => undo(h.id, h.reason)} busy={restore.isPending && restore.variables === h.id} />
            </Row>
          ))}
          {restore.error ? (
            <Muted role="alert" style={{ color: c.error }}>
              {restore.error.message}
            </Muted>
          ) : null}
        </View>
      )}
    </Sheet>
  )
}
