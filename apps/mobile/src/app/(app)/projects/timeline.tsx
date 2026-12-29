import { useRouter, type Href } from 'expo-router'
import { useMemo } from 'react'
import { View } from 'react-native'
import { useProjects } from '@/api/projects'
import { Fact, Facts } from '@/components/appliances/shared'
import { mediumDate } from '@/components/appliances/warranty'
import { Gantt, MonthCosts, ScheduleRow } from '@/components/projects/Timeline'
import { money } from '@/components/quotes/money'
import { Card, EmptyState, ErrorState, Loading, Muted, Screen, SectionHeader } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { buildSchedule } from '@/lib/schedule'
import { space, useColors } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

export default function TimelineScreen() {
  const c = useColors()
  const router = useRouter()
  const projects = useProjects()
  const today = todayIso()
  const s = useMemo(() => buildSchedule(projects.data ?? [], today), [projects.data, today])
  const titles = useMemo(() => new Map(s.projects.map((p) => [p.id, p.title])), [s])
  const open = (id: number) => router.push(`/projects/${id}` as Href, KEEP_MAIN)

  if (projects.isPending) return <Loading />
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshing={projects.isRefetching} onRefresh={() => projects.refetch()}>
      {projects.isError ? (
        <ErrorState error={projects.error} onRetry={() => projects.refetch()} />
      ) : !s.end ? (
        <EmptyState icon="calendar-outline" title="No open projects" body="Start a project to see when it can happen and what it costs." />
      ) : (
        <>
          <Card style={{ backgroundColor: c.surface2, gap: space.sm }}>
            <Facts>
              <Fact label="All done by" value={mediumDate(s.end)} />
              <Fact label="Total cost" value={money(s.cost)} />
              <Fact label="Still to spend" value={money(s.left)} />
            </Facts>
            {s.unpriced > 0 && <Muted>{`${s.unpriced} ${s.unpriced === 1 ? 'item has' : 'items have'} no price, so the cost will go up.`}</Muted>}
          </Card>
          <Gantt schedule={s} today={today} onOpen={open} />
          {s.months.length > 0 && <MonthCosts schedule={s} />}
          <View style={{ gap: space.sm }}>
            <SectionHeader title="In order" count={s.projects.length} />
            {s.projects.map((p) => (
              <ScheduleRow key={p.id} project={p} titles={titles} onPress={() => open(p.id)} />
            ))}
          </View>
        </>
      )}
    </Screen>
  )
}
