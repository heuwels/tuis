import { Ionicons } from '@expo/vector-icons'
import { useRouter } from 'expo-router'
import { useMemo, type ReactNode } from 'react'
import { View } from 'react-native'
import { useMeals, useRecentCompletions, useServerInfo, useShoppingLists, useStats, useTasks, useUsers } from '@/api/hooks'
import type { MealPlanEntry, Task } from '@/api/types'
import { closeOpenRow, ChoreGroup, ChoreRow, RowDivider } from '@/components/chores/ChoreRow'
import { useChoreActions } from '@/components/chores/useChoreActions'
import { CostsDueCard } from '@/components/finance/Recurring'
import { Card, ErrorState, Loading, Muted, ProgressBar, Row, Screen, SectionHeader, Text } from '@/components/ui'
import { groupChores, relativeDay, shortDate, todayIso } from '@/lib/dates'
import { useIdentity } from '@/lib/identity'
import { radius, space, useColors, useLayoutClass } from '@/lib/theme'

const SLOT_ORDER: Record<string, number> = { side: 0, main: 1, dessert: 2 }

function greeting(hour: number) {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function Stat({ label, value, tone }: { label: string; value: number | undefined; tone?: string }) {
  const c = useColors()
  return (
    <View style={{ flex: 1, minWidth: 96, backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line, padding: space.md, gap: 2 }}>
      <Text variant="title" color={tone ?? c.text} style={{ fontVariant: ['tabular-nums'] }}>
        {value ?? '–'}
      </Text>
      <Muted>{label}</Muted>
    </View>
  )
}

function Panel({ title, icon, onPress, children }: { title: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress?: () => void; children: ReactNode }) {
  const c = useColors()
  return (
    <Card onPress={onPress} accessibilityLabel={title}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row>
          <Ionicons name={icon} size={18} color={c.accent} />
          <Text variant="bodyStrong">{title}</Text>
        </Row>
        {onPress && <Ionicons name="chevron-forward" size={18} color={c.muted} />}
      </Row>
      {children}
    </Card>
  )
}

function TonightCard({ meals }: { meals: MealPlanEntry[] | undefined }) {
  const c = useColors()
  const router = useRouter()
  const sorted = [...(meals ?? [])].sort((a, b) => (SLOT_ORDER[a.slot] ?? 9) - (SLOT_ORDER[b.slot] ?? 9))
  return (
    <Panel title="Tonight" icon="restaurant-outline" onPress={() => router.navigate('/meals')}>
      {!meals ? (
        <Loading />
      ) : sorted.length === 0 ? (
        <Muted>No meal planned. Tap to plan one.</Muted>
      ) : (
        sorted.map((m) => (
          <Row key={m.id} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <Text variant="label" color={c.muted} style={{ textTransform: 'uppercase' }}>
                {m.slot}
              </Text>
              <Text variant="bodyStrong">{m.recipeName ?? m.customMeal ?? 'Meal'}</Text>
            </View>
            {m.recipePrepTime || m.recipeCookTime ? <Muted>{`${(m.recipePrepTime ?? 0) + (m.recipeCookTime ?? 0)} min`}</Muted> : null}
          </Row>
        ))
      )}
    </Panel>
  )
}

function ShoppingCard() {
  const c = useColors()
  const router = useRouter()
  const lists = useShoppingLists()
  const active = (lists.data ?? []).filter((l) => (l.itemCount ?? 0) - (l.checkedCount ?? 0) > 0)
  const toBuy = active.reduce((n, l) => n + (l.itemCount - (l.checkedCount ?? 0)), 0)
  return (
    <Panel title={toBuy ? `Shopping · ${toBuy} to buy` : 'Shopping'} icon="cart-outline" onPress={() => router.navigate('/shopping')}>
      {lists.isPending ? (
        <Loading />
      ) : active.length === 0 ? (
        <Muted>{lists.data?.length ? 'Everything is bought.' : 'No shopping lists yet.'}</Muted>
      ) : (
        active.slice(0, 3).map((l) => (
          <View key={l.id} style={{ gap: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: l.color ?? c.accent }} />
                <Text>{l.name}</Text>
              </Row>
              <Muted>{`${l.itemCount - (l.checkedCount ?? 0)} left`}</Muted>
            </Row>
            <ProgressBar value={l.itemCount ? (l.checkedCount ?? 0) / l.itemCount : 0} color={l.color ?? undefined} />
          </View>
        ))
      )}
    </Panel>
  )
}

function RecentCard({ hid }: { hid: number }) {
  const c = useColors()
  const recent = useRecentCompletions(hid)
  const today = todayIso()
  if (!recent.data?.length) return null
  return (
    <Panel title={`Done this week · ${recent.data.length}`} icon="checkmark-done-outline">
      {recent.data.slice(0, 6).map((r) => (
        <Row key={r.id} style={{ justifyContent: 'space-between' }}>
          <Text style={{ flex: 1 }} numberOfLines={1}>
            {r.taskName}
          </Text>
          <Muted>{[r.completedByName, relativeDay(r.completedAt.slice(0, 10), today)].filter(Boolean).join(' · ')}</Muted>
        </Row>
      ))}
      {recent.data.length > 6 && <Muted style={{ color: c.muted }}>{`${recent.data.length - 6} more`}</Muted>}
    </Panel>
  )
}

function DatabaseWarning() {
  const c = useColors()
  const info = useServerInfo()
  if (!info.data?.databaseDamaged) return null
  return (
    <Card style={{ borderColor: c.error }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Ionicons name="warning-outline" size={20} color={c.error} />
        <View style={{ flex: 1, gap: space.xs }} role="alert">
          <Text variant="bodyStrong">Your Tuis database is damaged</Text>
          <Text>Some things might not save. Tuis won’t delete any backups until this is fixed. The Tuis README explains how to repair it.</Text>
        </View>
      </Row>
    </Card>
  )
}

export default function HomeScreen() {
  const c = useColors()
  const router = useRouter()
  const layout = useLayoutClass()
  const { user, household } = useIdentity()
  const hid = household?.id ?? 0
  const today = todayIso()
  const tasks = useTasks(hid)
  const stats = useStats(hid)
  const meals = useMeals(today, today)
  const users = useUsers()
  const actions = useChoreActions(users.data ?? [])
  const usersById = new Map((users.data ?? []).map((u) => [u.id, u]))

  const groups = useMemo(() => groupChores(tasks.data ?? [], today), [tasks.data, today])
  const now: Task[] = [...groups.overdue, ...groups.today]
  const soon = groups.week.slice(0, 5)

  const refresh = () => {
    void tasks.refetch()
    void stats.refetch()
    void meals.refetch()
  }

  const chores = (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.sm }}>
        <SectionHeader title="To do now" count={now.length} />
        {tasks.isPending ? (
          <Loading />
        ) : tasks.isError ? (
          <ErrorState error={tasks.error} onRetry={() => tasks.refetch()} />
        ) : now.length === 0 ? (
          <Card>
            <Row>
              <Ionicons name="sunny-outline" size={20} color={c.done} />
              <Text>Nothing is due today. Enjoy your day.</Text>
            </Row>
          </Card>
        ) : (
          <ChoreGroup>
            {now.map((task, i) => (
              <View key={task.id}>
                {i > 0 && <RowDivider />}
                <ChoreRow task={task} assignee={task.assignedTo ? usersById.get(task.assignedTo) : undefined} onComplete={actions.complete} onUndo={actions.undo} onSnooze={actions.snooze} onOpen={actions.open} />
              </View>
            ))}
          </ChoreGroup>
        )}
      </View>
      {soon.length > 0 && (
        <View style={{ gap: space.sm }}>
          <SectionHeader title="Coming up" count={groups.week.length} />
          <ChoreGroup>
            {soon.map((task, i) => (
              <View key={task.id}>
                {i > 0 && <RowDivider />}
                <ChoreRow task={task} assignee={task.assignedTo ? usersById.get(task.assignedTo) : undefined} onComplete={actions.complete} onUndo={actions.undo} onSnooze={actions.snooze} onOpen={actions.open} />
              </View>
            ))}
          </ChoreGroup>
          <Muted onPress={() => router.navigate('/chores')} style={{ color: c.accent }} accessibilityRole="link">
            See all chores
          </Muted>
        </View>
      )}
    </View>
  )

  const side = (
    <View style={{ gap: space.lg }}>
      <CostsDueCard />
      <TonightCard meals={meals.data} />
      <ShoppingCard />
      <RecentCard hid={hid} />
    </View>
  )

  const expanded = layout === 'expanded'
  return (
    <Screen wide={expanded} onScrollStart={closeOpenRow} refreshing={tasks.isRefetching} onRefresh={refresh}>
      <View style={{ gap: 2 }}>
        <Text variant="heading">{`${greeting(new Date().getHours())}, ${user?.name ?? 'there'}`}</Text>
        <Muted variant="body">{shortDate(today)}</Muted>
      </View>
      <DatabaseWarning />
      <Row style={{ flexWrap: 'wrap' }}>
        <Stat label="Late" value={stats.data?.overdueTasks} tone={stats.data?.overdueTasks ? c.late : c.done} />
        <Stat label="Due this week" value={stats.data?.tasksDueSoon} />
        <Stat label="Done this week" value={stats.data?.completionsThisWeek} />
        {layout !== 'compact' && <Stat label="Done this month" value={stats.data?.completionsThisMonth} />}
      </Row>
      {actions.error && <ErrorState error={actions.error} />}
      {expanded ? (
        <Row style={{ alignItems: 'flex-start', gap: space.xl }}>
          <View style={{ flex: 3 }}>{chores}</View>
          <View style={{ flex: 2 }}>{side}</View>
        </Row>
      ) : (
        <>
          <TonightCard meals={meals.data} />
          {chores}
          <CostsDueCard />
          <ShoppingCard />
          <RecentCard hid={hid} />
        </>
      )}
      {actions.sheets}
    </Screen>
  )
}
