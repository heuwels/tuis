import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { useRecentCompletions, useStats } from '@/api/hooks'
import { BarChart, LineChart } from '@/components/charts'
import { bestDay, byPerson, dayLabel, fillDays, runningTotal, sortedAreas } from '@/components/stats/logic'
import { CardGrid, ChartCard, StatTile } from '@/components/stats/StatsCards'
import { Avatar, Chip, Divider, EmptyState, ErrorState, Loading, Muted, ProgressBar, Row, Screen, Text } from '@/components/ui'
import { shortDate, todayIso } from '@/lib/dates'
import { useIdentity } from '@/lib/identity'
import { personColor, space, useColors, useLayoutClass } from '@/lib/theme'

function BarRow({ label, count, max, color, lead }: { label: string; count: number; max: number; color?: string; lead?: React.ReactNode }) {
  const c = useColors()
  return (
    <View style={{ gap: space.xs }} accessibilityLabel={`${label}: ${count}`}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row style={{ flex: 1 }}>
          {lead}
          <Text numberOfLines={1} style={{ flex: 1 }}>
            {label}
          </Text>
        </Row>
        <Text variant="bodyStrong" color={c.textSoft} style={{ fontVariant: ['tabular-nums'] }}>
          {count}
        </Text>
      </Row>
      <ProgressBar value={max ? count / max : 0} color={color} />
    </View>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export default function StatsScreen() {
  const c = useColors()
  const layout = useLayoutClass()
  const { household, users } = useIdentity()
  const stats = useStats(household?.id)
  const recent = useRecentCompletions(household?.id)
  const [view, setView] = useState<'daily' | 'total'>('daily')
  const today = todayIso()

  const days = useMemo(() => fillDays(stats.data?.completionsByDay ?? [], today), [stats.data, today])
  const people = useMemo(() => byPerson(recent.data ?? []), [recent.data])
  const refresh = () => {
    void stats.refetch()
    void recent.refetch()
  }

  if (stats.isPending) return <Loading label="Loading stats" />
  if (stats.isError)
    return (
      <Screen>
        <ErrorState error={stats.error} onRetry={refresh} />
      </Screen>
    )

  const s = stats.data
  const areas = sortedAreas(s.completionsByArea)
  const areaMax = Math.max(0, ...areas.map((a) => a.count))
  const best = bestDay(days)
  const last30 = days.reduce((sum, d) => sum + d.count, 0)
  const colorOf = (userId: number | null) => {
    const color = users.find((u) => u.id === userId)?.color
    return personColor(color, c.accent)
  }

  return (
    <Screen wide={layout !== 'compact'} refreshing={stats.isRefetching} onRefresh={refresh}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <StatTile label="Chores" value={s.totalTasks} icon="list-outline" />
        <StatTile label="Late" value={s.overdueTasks} icon="alert-circle-outline" tone={s.overdueTasks ? c.late : c.done} />
        <StatTile label="Due this week" value={s.tasksDueSoon} icon="time-outline" tone={s.tasksDueSoon ? c.today : undefined} />
        <StatTile label="Done this week" value={s.completionsThisWeek} icon="checkmark-circle-outline" tone={c.done} />
        <StatTile label="Done this month" value={s.completionsThisMonth} icon="calendar-outline" />
      </View>

      <CardGrid>
        <ChartCard
          title="Done in the last 30 days"
          icon="trending-up-outline"
          action={
            <Row>
              <Chip label="Each day" selected={view === 'daily'} onPress={() => setView('daily')} />
              <Chip label="Running total" selected={view === 'total'} onPress={() => setView('total')} />
            </Row>
          }
          footer={last30 ? `${plural(last30, 'chore', 'chores')} done in 30 days.${best ? ` The best day was ${shortDate(best.date)} with ${best.count}.` : ''}` : undefined}>
          {last30 === 0 ? (
            <EmptyState icon="bar-chart-outline" title="No chores done yet" body="Mark a chore as done to start the chart." />
          ) : view === 'daily' ? (
            <BarChart data={days.map((d) => ({ label: dayLabel(d.date), value: d.count }))} accessibilityLabel={`Chores done each day for the last 30 days. Total ${last30}.`} />
          ) : (
            <LineChart labels={days.map((d) => dayLabel(d.date))} series={[{ name: 'Running total', values: runningTotal(days) }]} minZero accessibilityLabel={`Running total of chores done in the last 30 days. Total ${last30}.`} />
          )}
        </ChartCard>

        <ChartCard title="Done by area this month" icon="home-outline">
          {areas.length === 0 ? (
            <Muted>No chores done this month.</Muted>
          ) : (
            areas.map((a) => <BarRow key={a.area} label={a.area} count={a.count} max={areaMax} />)
          )}
        </ChartCard>

        <ChartCard title="Done most this month" icon="trophy-outline">
          {s.mostCompletedTasks.length === 0 ? (
            <Muted>No chores done this month.</Muted>
          ) : (
            s.mostCompletedTasks.map((t, i) => (
              <View key={t.taskId} style={{ gap: space.sm }}>
                {i > 0 && <Divider />}
                <Row style={{ justifyContent: 'space-between' }} gap={space.md}>
                  <Text variant="label" color={c.muted} style={{ width: 24, fontVariant: ['tabular-nums'] }}>
                    {`${i + 1}`}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1}>{t.taskName}</Text>
                    <Muted>{t.area}</Muted>
                  </View>
                  <Text variant="bodyStrong" color={c.textSoft}>
                    {plural(t.count, 'time', 'times')}
                  </Text>
                </Row>
              </View>
            ))
          )}
        </ChartCard>

        <ChartCard title="Done this week by person" icon="people-outline">
          {recent.isPending ? (
            <Loading />
          ) : recent.isError ? (
            <ErrorState error={recent.error} onRetry={() => recent.refetch()} />
          ) : people.length === 0 ? (
            <Muted>No chores done this week.</Muted>
          ) : (
            people.map((p) => (
              <BarRow
                key={p.userId ?? 'none'}
                label={p.name}
                count={p.count}
                max={people[0].count}
                color={colorOf(p.userId)}
                lead={<Avatar name={p.name} color={users.find((u) => u.id === p.userId)?.color} size={24} />}
              />
            ))
          )}
        </ChartCard>
      </CardGrid>
    </Screen>
  )
}
