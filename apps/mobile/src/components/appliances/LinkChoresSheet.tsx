import { useState } from 'react'
import { useLinkChores, useTasks } from '@/api/hooks'
import { useAppliances, type Appliance } from '@/api/house'
import { Button, Checkbox, ErrorState, Field, Loading, Muted, Row, Sheet, Text } from '@/components/ui'
import { haptics } from '@/lib/haptics'
import { useIdentity } from '@/lib/identity'
import { space, useColors } from '@/lib/theme'

/** Choose the chores that belong to an appliance. A tick here links a chore. It does not mark it as done. */
export function LinkChoresSheet({ open, onClose, appliance }: { open: boolean; onClose: () => void; appliance: Pick<Appliance, 'id' | 'name'> }) {
  const c = useColors()
  const hid = useIdentity().household?.id ?? 0
  const tasks = useTasks(open ? hid : undefined)
  const appliances = useAppliances()
  const link = useLinkChores(hid)
  const [search, setSearch] = useState('')
  // Only the chores that the person changed, so a refresh of the list keeps the choice.
  const [changed, setChanged] = useState<Record<number, boolean>>({})

  const all = tasks.data ?? []
  const isLinked = (id: number, applianceId: number | null) => changed[id] ?? applianceId === appliance.id
  const text = search.trim().toLowerCase()
  const shown = all.filter((t) => !text || t.name.toLowerCase().includes(text)).sort((a, b) => Number(b.applianceId === appliance.id) - Number(a.applianceId === appliance.id) || a.name.localeCompare(b.name))
  const changes = all.filter((t) => isLinked(t.id, t.applianceId) !== (t.applianceId === appliance.id)).map((t) => ({ id: t.id, applianceId: isLinked(t.id, t.applianceId) ? appliance.id : null }))

  const save = () =>
    link.mutate(changes, {
      onSuccess: () => {
        haptics.success()
        onClose()
      },
    })

  return (
    <Sheet open={open} onClose={onClose} title="Link chores" footer={<Button label="Save" icon="link-outline" onPress={save} disabled={changes.length === 0} busy={link.isPending} testID="link-chores-save" />}>
      <Muted>{`Choose the chores for ${appliance.name}. This doesn't mark them as done.`}</Muted>
      <Field placeholder="Search chores" value={search} onChangeText={setSearch} accessibilityLabel="Search chores to link" />
      {tasks.isPending ? (
        <Loading />
      ) : tasks.isError ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
      ) : shown.length === 0 ? (
        <Muted>No chores found.</Muted>
      ) : (
        shown.map((t) => {
          const linked = isLinked(t.id, t.applianceId)
          const toggle = () => setChanged((s) => ({ ...s, [t.id]: !linked }))
          const other = t.applianceId && t.applianceId !== appliance.id ? appliances.data?.find((a) => a.id === t.applianceId)?.name : null
          return (
            <Row key={t.id} style={{ gap: space.md }}>
              <Checkbox checked={linked} onPress={toggle} label={t.name} />
              <Text style={{ flex: 1 }} onPress={toggle}>
                {t.name}
              </Text>
              <Muted>{other ? `Linked to ${other}` : t.frequency}</Muted>
            </Row>
          )
        })
      )}
      {link.error && <Muted style={{ color: c.error }}>{link.error.message}</Muted>}
    </Sheet>
  )
}
