import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useProjects } from '@/api/projects'
import { SearchField, SplitView } from '@/components/appliances/shared'
import { TimelineTile } from '@/components/projects/Timeline'
import { ProjectCard } from '@/components/projects/ProjectCard'
import { ProjectDetail } from '@/components/projects/ProjectDetail'
import { NewProjectSheet } from '@/components/projects/ProjectForm'
import { Button, Chip, ChipRow, EmptyState, ErrorState, Loading, Muted, Row, Screen } from '@/components/ui'
import { isOpen } from '@/lib/schedule'
import { space, useLayoutClass } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

type Filter = 'active' | 'done' | 'all'

export default function ProjectsScreen() {
  const router = useRouter()
  const layout = useLayoutClass()
  const projects = useProjects()
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('active')
  const [picked, setPicked] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)

  const all = useMemo(() => projects.data ?? [], [projects.data])
  const openIds = useMemo(() => new Set(all.filter((p) => isOpen(p.status)).map((p) => p.id)), [all])
  const text = search.trim().toLowerCase()
  const list = all.filter(
    (p) => (filter === 'all' || (filter === 'active' ? isOpen(p.status) : !isOpen(p.status))) && (!text || p.title.toLowerCase().includes(text) || p.summary?.toLowerCase().includes(text)),
  )
  const split = layout === 'expanded'
  const selected = picked && list.some((p) => p.id === picked) ? picked : split ? (list[0]?.id ?? null) : null
  const open = (id: number) => (split ? setPicked(id) : router.push(`/projects/${id}` as Href, KEEP_MAIN))
  const filtered = !!text || filter !== 'all'
  const counts = { active: all.filter((p) => isOpen(p.status)).length, done: all.filter((p) => !isOpen(p.status)).length }

  const listView = (
    <>
      <Row>
        <SearchField value={search} onChange={setSearch} label="Search projects" />
        <Button label="New" icon="add" onPress={() => setCreating(true)} testID="new-project" />
      </Row>
      <ChipRow>
        <Chip label={`Active · ${counts.active}`} selected={filter === 'active'} onPress={() => setFilter('active')} />
        <Chip label={`Finished · ${counts.done}`} selected={filter === 'done'} onPress={() => setFilter('done')} />
        <Chip label={`All · ${all.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
      </ChipRow>
      <TimelineTile projects={all} onPress={() => router.push('/projects/timeline' as Href, KEEP_MAIN)} />
      {projects.isPending ? (
        <Loading />
      ) : projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState
          icon="hammer-outline"
          title={all.length === 0 ? 'No projects yet' : 'No projects match'}
          body={all.length === 0 ? 'Plan a job around the house with Claude, or start one here.' : filtered ? 'Change the search or the filter.' : undefined}
          action={all.length === 0 ? <Button label="Start a project" icon="add" onPress={() => setCreating(true)} /> : undefined}
        />
      ) : (
        <View style={layout === 'medium' ? { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } : { gap: space.sm }}>
          {list.map((p) => (
            <View key={p.id} style={layout === 'medium' ? { width: '49%' } : undefined}>
              <ProjectCard project={p} waiting={p.dependsOn.filter((id) => openIds.has(id)).length} selected={split && p.id === selected} onPress={() => open(p.id)} />
            </View>
          ))}
        </View>
      )}
    </>
  )

  const form = <NewProjectSheet key={creating ? 'new' : 'closed'} open={creating} onClose={() => setCreating(false)} onSaved={open} />

  if (!split) {
    return (
      <Screen wide={layout === 'medium'} refreshing={projects.isRefetching} onRefresh={() => projects.refetch()}>
        {listView}
        {form}
      </Screen>
    )
  }
  return (
    <SplitView
      list={listView}
      refreshing={projects.isRefetching}
      onRefresh={() => projects.refetch()}
      detail={selected ? <ProjectDetail key={selected} id={selected} onDeleted={() => setPicked(null)} /> : <Muted>Choose a project.</Muted>}>
      {form}
    </SplitView>
  )
}
