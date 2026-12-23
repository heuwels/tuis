import { Ionicons } from '@expo/vector-icons'
import { useRef } from 'react'
import { Platform, Pressable, StyleSheet, View } from 'react-native'
import ReanimatedSwipeable, { SwipeDirection, type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable'
import type { SnoozeDuration, Task, User } from '@/api/types'
import { choreBucket, relativeDay, todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { radius, space, useColors } from '@/lib/theme'
import { Avatar, Text } from '../ui'

export const SNOOZES: { label: string; value: SnoozeDuration }[] = [
  { label: '1 day', value: '1day' },
  { label: '3 days', value: '3days' },
  { label: '1 week', value: '1week' },
  { label: '2 weeks', value: '2weeks' },
]

// The row that shows its snooze buttons. Only one row is open at a time.
let openRow: SwipeableMethods | null = null

/** Close the open row. The lists call it when a scroll starts, so its buttons are not under the thumb. */
export function closeOpenRow() {
  openRow?.close()
  openRow = null
}

/** The sideways distance before a swipe starts. The list scrolls after about 10, so a slanted scroll stays a scroll. */
const SWIPE_START = 30

interface Props {
  task: Task
  assignee?: User
  onComplete: (task: Task) => void
  /** Take back a completion. */
  onUndo: (task: Task) => void
  onSnooze: (task: Task, duration: SnoozeDuration) => void
  onOpen: (task: Task) => void
  /** Daily chores have no due date to show. */
  compact?: boolean
}

export function ChoreRow({ task, assignee, onComplete, onUndo, onSnooze, onOpen, compact }: Props) {
  const c = useColors()
  const ref = useRef<SwipeableMethods>(null)
  const today = todayIso()
  const bucket = choreBucket(task, today)
  const dueColor = bucket === 'overdue' ? c.late : bucket === 'today' ? c.today : c.muted
  const doneToday = task.lastCompleted === today

  // A second tap on a chore that is done today takes it back. It must not record it again.
  const toggleDone = () => {
    if (doneToday) return onUndo(task)
    haptics.success()
    onComplete(task)
  }

  const row = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, backgroundColor: c.surface }}>
      <Pressable
        onPress={toggleDone}
        accessibilityRole="button"
        accessibilityLabel={`Mark ${task.name} as ${doneToday ? 'not done' : 'done'}`}
        hitSlop={10}
        style={({ pressed }) => ({
          width: 28,
          height: 28,
          borderRadius: 14,
          borderWidth: 2,
          borderColor: doneToday ? c.done : bucket === 'overdue' ? c.late : c.line,
          backgroundColor: doneToday ? c.done : pressed ? c.accentSoft : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        })}>
        {doneToday && <Ionicons name="checkmark" size={16} color={c.accentInk} />}
      </Pressable>
      <Pressable style={{ flex: 1, gap: 2 }} onPress={() => onOpen(task)} accessibilityRole="button" accessibilityHint="Shows the chore details">
        <Text variant="bodyStrong" numberOfLines={2}>
          {task.name}
        </Text>
        <Text variant="small" color={c.muted} numberOfLines={1}>
          {[task.area, task.frequency, task.notes].filter(Boolean).join(' · ')}
        </Text>
      </Pressable>
      {!compact && task.nextDue && bucket !== 'asNeeded' && (
        <Text variant="small" color={dueColor} style={{ fontVariant: ['tabular-nums'] }}>
          {relativeDay(task.nextDue, today)}
        </Text>
      )}
      {assignee && <Avatar name={assignee.name} color={assignee.color} size={24} />}
    </View>
  )

  // Swipe on touch screens. The web uses the buttons and the details sheet.
  if (Platform.OS === 'web') return row

  return (
    <ReanimatedSwipeable
      ref={ref}
      dragOffsetFromLeft={SWIPE_START}
      dragOffsetFromRight={-SWIPE_START}
      friction={2}
      leftThreshold={72}
      rightThreshold={72}
      overshootLeft={false}
      overshootRight={false}
      onSwipeableOpen={(direction) => {
        if (direction === SwipeDirection.RIGHT) {
          toggleDone()
          ref.current?.close()
        } else {
          if (openRow !== ref.current) closeOpenRow()
          openRow = ref.current
          haptics.tap()
        }
      }}
      onSwipeableClose={() => {
        if (openRow === ref.current) openRow = null
      }}
      renderLeftActions={() => (
        <View style={[styles.action, { backgroundColor: doneToday ? c.muted : c.done, alignItems: 'flex-start' }]}>
          <Ionicons name={doneToday ? 'arrow-undo' : 'checkmark-circle'} size={24} color="#fff" />
          <Text variant="small" color="#fff">
            {doneToday ? 'Not done' : 'Done'}
          </Text>
        </View>
      )}
      renderRightActions={() => (
        <View style={{ flexDirection: 'row' }}>
          {SNOOZES.slice(0, 3).map((s) => (
            <Pressable
              key={s.value}
              accessibilityRole="button"
              accessibilityLabel={`Snooze ${task.name} for ${s.label}`}
              onPress={() => {
                onSnooze(task, s.value)
                ref.current?.close()
              }}
              style={[styles.snooze, { backgroundColor: c.today }]}>
              <Ionicons name="alarm-outline" size={18} color="#fff" />
              <Text variant="small" color="#fff">
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}>
      {row}
    </ReanimatedSwipeable>
  )
}

const styles = StyleSheet.create({
  action: { flex: 1, justifyContent: 'center', paddingHorizontal: space.xl, gap: 2 },
  snooze: { width: 72, alignItems: 'center', justifyContent: 'center', gap: 2, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: '#ffffff55' },
})

export function ChoreGroup({ children }: { children: React.ReactNode }) {
  const c = useColors()
  return <View style={{ borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: c.line, backgroundColor: c.surface }}>{children}</View>
}

export function RowDivider() {
  const c = useColors()
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.line, marginLeft: space.lg + 28 + space.md }} />
}
