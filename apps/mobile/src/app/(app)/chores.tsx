import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useTasks, useUsers } from '@/api/hooks'
import type { Task } from '@/api/types'
import { closeOpenRow, ChoreGroup, ChoreRow, RowDivider } from '@/components/chores/ChoreRow'
import { useChoreActions } from '@/components/chores/useChoreActions'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Field, Loading, Row, Screen, SectionHeader } from '@/components/ui'
import { BUCKET_TITLES, groupChores, type ChoreBucket } from '@/lib/dates'
import { useIdentity } from '@/lib/identity'
import { space, useLayoutClass } from '@/lib/theme'

const LEFT: ChoreBucket[] = ['overdue', 'today', 'week']
const RIGHT: ChoreBucket[] = ['later', 'asNeeded', 'daily']

export default function ChoresScreen() {
  const { household, user } = useIdentity()
  const layout = useLayoutClass()
  const tasks = useTasks(household?.id)
  const users = useUsers()
  const actions = useChoreActions(users.data ?? [])
  const [search, setSearch] = useState('')
  const [area, setArea] = useState<string | null>(null)
  const [mine, setMine] = useState(false)

  const all = useMemo(() => tasks.data ?? [], [tasks.data])
  const areas = useMemo(() => Array.from(new Set(all.map((t) => t.area))).sort(), [all])
  const filtered = useMemo(() => {
    const text = search.trim().toLowerCase()
    return all.filter(
      (t) =>
        (!area || t.area === area) &&
        (!mine || t.assignedTo === user?.id) &&
        (!text || [t.name, t.notes, t.extendedNotes, t.area].some((v) => v?.toLowerCase().includes(text))),
    )
  }, [all, search, area, mine, user?.id])
  const groups = useMemo(() => groupChores(filtered), [filtered])

  const usersById = new Map((users.data ?? []).map((u) => [u.id, u]))
  const section = (bucket: ChoreBucket) => {
    const list = groups[bucket]
    if (list.length === 0) return null
    return (
      <View key={bucket} style={{ gap: space.sm }}>
        <SectionHeader title={BUCKET_TITLES[bucket]} count={list.length} />
        <ChoreGroup>
          {list.map((task: Task, i: number) => (
            <View key={task.id}>
              {i > 0 && <RowDivider />}
              <ChoreRow
                task={task}
                assignee={task.assignedTo ? usersById.get(task.assignedTo) : undefined}
                onComplete={actions.complete}
                onUndo={actions.undo}
                onSnooze={actions.snooze}
                onOpen={actions.open}
                compact={bucket === 'daily'}
              />
            </View>
          ))}
        </ChoreGroup>
      </View>
    )
  }

  const expanded = layout === 'expanded'
  return (
    <Screen wide={expanded} onScrollStart={closeOpenRow} refreshing={tasks.isRefetching} onRefresh={() => tasks.refetch()}>
      <Row style={{ flexWrap: 'wrap' }}>
        <View style={{ flex: 1, minWidth: 200 }}>
          <Field placeholder="Search chores" value={search} onChangeText={setSearch} clearButtonMode="while-editing" accessibilityLabel="Search chores" />
        </View>
        <Button label="New chore" icon="add" onPress={actions.create} testID="new-chore" />
      </Row>
      <ChipRow>
        <Chip label="Everyone" selected={!mine} onPress={() => setMine(false)} />
        <Chip label="Mine" icon="person-outline" selected={mine} onPress={() => setMine(true)} />
        <View style={{ width: space.sm }} />
        <Chip label="All areas" selected={!area} onPress={() => setArea(null)} />
        {areas.map((a) => (
          <Chip key={a} label={a} selected={area === a} onPress={() => setArea(area === a ? null : a)} />
        ))}
      </ChipRow>
      {actions.error && <ErrorState error={actions.error} />}
      {tasks.isPending ? (
        <Loading />
      ) : tasks.isError ? (
        <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="checkmark-done-outline" title={all.length ? 'No chores match' : 'No chores yet'} body={all.length ? 'Change the search or the filters.' : 'Add the jobs that keep your home running.'} />
      ) : expanded ? (
        <Row style={{ alignItems: 'flex-start', gap: space.xl }}>
          <View style={{ flex: 1, gap: space.lg }}>{LEFT.map(section)}</View>
          <View style={{ flex: 1, gap: space.lg }}>{RIGHT.map(section)}</View>
        </Row>
      ) : (
        [...LEFT, ...RIGHT].map(section)
      )}
      {actions.sheets}
    </Screen>
  )
}
