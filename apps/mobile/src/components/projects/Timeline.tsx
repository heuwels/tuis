import { useRouter, type Href } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, View } from 'react-native'
import Svg, { G, Line, Path, Rect, Text as SvgText } from 'react-native-svg'
import { useProjects, type ProjectSummary } from '@/api/projects'
import { ActionTile, Fact, Facts, Pill, toneColors } from '@/components/appliances/shared'
import { mediumDate } from '@/components/appliances/warranty'
import { ChartKey } from '@/components/charts'
import { money } from '@/components/quotes/money'
import { Card, Muted, Row, SectionHeader, Text } from '@/components/ui'
import { todayIso } from '@/lib/dates'
import { buildSchedule, projectCost, projectsBefore, type Schedule, type ScheduledProject } from '@/lib/schedule'
import { ganttLayout } from '@/lib/gantt'
import { fonts, radius, space, useColors } from '@/lib/theme'
import { KEEP_MAIN } from '@/lib/nav'

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
const range = (p: { start: string; end: string }) => (p.start === p.end ? mediumDate(p.start) : `${mediumDate(p.start)} to ${mediumDate(p.end)}`)

/** Opens the timeline from the list of projects. */
export function TimelineTile({ projects, onPress }: { projects: ProjectSummary[]; onPress: () => void }) {
  const s = useMemo(() => buildSchedule(projects, todayIso()), [projects])
  if (!s.end) return null
  // An ActionTile grows to fill a row. In a column it would grow taller.
  return (
    <Row>
      <ActionTile icon="calendar-outline" label="Timeline and cost" detail={`Done by ${mediumDate(s.end)}${s.left > 0 ? ` · ${money(s.left)} to go` : ''}`} onPress={onPress} testID="open-timeline" />
    </Row>
  )
}

const ROW = 52
const BAR = 16
const BAR_TOP = 26
const AXIS = 24

/** One row for each project, with an arrow from each project to the ones that wait for it. */
export function Gantt({ schedule, today, onOpen }: { schedule: Schedule; today: string; onOpen: (id: number) => void }) {
  const c = useColors()
  const [width, setWidth] = useState(0)
  const g = ganttLayout(schedule, today, width)
  const height = AXIS + schedule.projects.length * ROW
  const barColor = (p: ScheduledProject) => (p.lateDays > 0 ? c.late : c.accent)
  return (
    <View style={{ gap: space.md }}>
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ height }} testID="gantt">
        {width > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={g.width > width} scrollEnabled={g.width > width}>
            <View accessibilityLabel="Project timeline" role="img">
              <Svg width={g.width} height={height}>
                {g.months.map((m) => (
                  <G key={m.label + m.x}>
                    <Line x1={m.x} x2={m.x} y1={0} y2={height} stroke={c.line} strokeWidth={1} />
                    {m.showLabel && (
                      <SvgText x={m.x + 4} y={12} fontSize={10} fill={c.muted} fontFamily={fonts.regular}>
                        {m.label}
                      </SvgText>
                    )}
                  </G>
                ))}
                <Line x1={g.today} x2={g.today} y1={16} y2={height} stroke={c.today} strokeWidth={1.5} strokeDasharray="3 3" />
                {g.bars.map((b, i) => {
                  const p = schedule.projects[i]
                  const y = AXIS + i * ROW + BAR_TOP
                  return (
                    <G key={p.id}>
                      <Rect x={b.x} y={y} width={b.width} height={BAR} rx={4} fill={barColor(p)} opacity={p.critical ? 1 : 0.45} />
                      {b.target !== null && <Path d={`M ${b.target} ${y - 3} V ${y + BAR + 3}`} stroke={c.text} strokeWidth={2} />}
                    </G>
                  )
                })}
                {g.links.map((l) => {
                  const from = AXIS + l.from * ROW + BAR_TOP + BAR / 2
                  const down = l.to > l.from
                  const to = AXIS + l.to * ROW + BAR_TOP + (down ? 0 : BAR)
                  const tip = down ? -5 : 5
                  return (
                    <G key={`${l.from}-${l.to}`}>
                      <Path d={`M ${l.x1} ${from} H ${l.x2} V ${to + tip}`} fill="none" stroke={c.muted} strokeWidth={1.5} />
                      <Path d={`M ${l.x2 - 4} ${to + tip} L ${l.x2 + 4} ${to + tip} L ${l.x2} ${to} Z`} fill={c.muted} />
                    </G>
                  )
                })}
              </Svg>
            </View>
          </ScrollView>
        )}
        {schedule.projects.map((p, i) => (
          <Pressable
            key={p.id}
            onPress={() => onOpen(p.id)}
            accessibilityRole="button"
            accessibilityLabel={`Open ${p.title}`}
            style={{ position: 'absolute', left: 0, top: AXIS + i * ROW + 3, maxWidth: '100%', backgroundColor: c.bg, borderRadius: radius.sm, paddingRight: space.xs }}>
            <Text variant="small" numberOfLines={1}>
              {p.title}
            </Text>
          </Pressable>
        ))}
      </View>
      <ChartKey
        items={[
          { name: 'Sets the finish date', color: c.accent },
          { name: 'Has time to spare', color: `${c.accent}73` },
          ...(schedule.projects.some((p) => p.lateDays > 0) ? [{ name: 'Misses its finish-by date', color: c.late }] : []),
          ...(g.bars.some((b) => b.target !== null) ? [{ name: 'Finish by', color: c.text }] : []),
          { name: 'Today', color: c.today },
        ]}
      />
    </View>
  )
}

const DURATION_NOTES = { set: '', steps: ', from the steps', default: ', a guess' }

/** The dates, the cost and the reasons, in words. */
export function ScheduleRow({ project: p, titles, onPress }: { project: ScheduledProject; titles: Map<number, string>; onPress: () => void }) {
  return (
    <Card onPress={onPress} accessibilityLabel={`${p.title}, ${range(p)}`} style={{ gap: space.xs }}>
      <Row style={{ alignItems: 'flex-start' }}>
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {p.title}
        </Text>
        <Text variant="bodyStrong">{p.costFrom === 'none' ? 'No price' : money(p.cost)}</Text>
      </Row>
      <Muted testID={`schedule-dates-${p.id}`}>{`${range(p)} · ${plural(p.days, 'day')}${DURATION_NOTES[p.durationFrom]}`}</Muted>
      {p.waitsFor.length > 0 && <Muted>{`After ${p.waitsFor.map((id) => titles.get(id)).join(', ')}`}</Muted>}
      {p.movedFrom && <Muted>{`You wanted to start on ${mediumDate(p.movedFrom)}, but it has to wait.`}</Muted>}
      {(p.lateDays > 0 || p.costFrom === 'budget' || p.status === 'on_hold') && (
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {p.status === 'on_hold' && <Pill label="On hold" tone="quiet" />}
          {p.lateDays > 0 && <Pill label={`${plural(p.lateDays, 'day')} late`} tone="bad" icon="flag-outline" />}
          {p.costFrom === 'budget' && <Pill label="Uses the budget" tone="quiet" />}
        </Row>
      )}
    </Card>
  )
}

/** The money still to spend, by the month that each project starts. */
export function MonthCosts({ schedule }: { schedule: Schedule }) {
  const c = useColors()
  const max = Math.max(...schedule.months.map((m) => m.cost), 1)
  return (
    <View style={{ gap: space.sm }}>
      <SectionHeader title="When the money goes" />
      {schedule.months.map((m) => (
        <Row key={m.month} gap={space.md}>
          <Muted style={{ width: 72 }}>{mediumDate(`${m.month}-01`).slice(2)}</Muted>
          <View style={{ flex: 1 }}>
            <View style={{ width: `${(m.cost / max) * 100}%`, height: 14, borderRadius: 4, backgroundColor: c.accent }} />
          </View>
          <Text variant="small" style={{ minWidth: 64, textAlign: 'right' }}>
            {money(m.cost)}
          </Text>
        </Row>
      ))}
      <Muted>Each project’s cost counts in the month it starts.</Muted>
    </View>
  )
}

/** On a project: its dates, what it waits for, what waits for it, and the cost of the whole chain. */
export function PlaceCard({ id }: { id: number }) {
  const c = useColors()
  const router = useRouter()
  const projects = useProjects()
  const all = useMemo(() => projects.data ?? [], [projects.data])
  const s = useMemo(() => buildSchedule(all, todayIso()), [all])
  const p = s.projects.find((x) => x.id === id)
  if (!p) return null
  const chain = projectsBefore(id, all)
  const before = s.projects.filter((x) => p.waitsFor.includes(x.id))
  const after = s.projects.filter((x) => x.waitsFor.includes(id))
  // The whole chain counts, so finished projects are in the sum too. Cancelled ones are not.
  const chainCost = p.cost + all.filter((x) => chain.has(x.id) && x.status !== 'cancelled').reduce((sum, x) => sum + projectCost(x).cost, 0)
  const links = (title: string, list: ScheduledProject[], detail: (x: ScheduledProject) => string) =>
    list.length > 0 && (
      <View style={{ gap: space.xs }}>
        <Muted>{title}</Muted>
        {list.map((x) => (
          <Text key={x.id} color={c.accent} accessibilityRole="link" onPress={() => router.push(`/projects/${x.id}` as Href, KEEP_MAIN)}>
            {`${x.title} · ${detail(x)}`}
          </Text>
        ))}
      </View>
    )
  return (
    <Card style={{ gap: space.md }}>
      <Facts>
        <Fact label="Starts" value={mediumDate(p.start)} />
        <Fact label="Finishes" value={mediumDate(p.end)} tone={p.lateDays > 0 ? 'bad' : undefined} />
        <Fact label="Takes" value={plural(p.days, 'day')} />
        {chain.size > 0 && <Fact label="Cost with earlier projects" value={money(chainCost)} />}
      </Facts>
      {p.lateDays > 0 && <Muted style={{ color: toneColors(c, 'bad').fg }}>{`${plural(p.lateDays, 'day')} after your finish-by date.`}</Muted>}
      {links('Do first', before, (x) => `done by ${mediumDate(x.end)}`)}
      {links('Waiting for this', after, (x) => `can start ${mediumDate(x.start)}`)}
    </Card>
  )
}
