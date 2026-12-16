import { useState } from 'react'
import { Alert, Platform, View } from 'react-native'
import { useDeleteTask, useSaveTask, type TaskInput } from '@/api/hooks'
import type { SnoozeDuration, Task, User } from '@/api/types'
import { TASK_AREAS, TASK_FREQUENCIES } from '@/api/types'
import { addDays, relativeDay, shortDate, todayIso } from '@/lib/dates'
import { space, useColors } from '@/lib/theme'
import { Avatar, Button, Chip, Divider, Field, Muted, Row, Sheet, Text } from '../ui'
import { SNOOZES } from './ChoreRow'

const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

export function confirm(title: string, message: string, action: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`))
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ]),
  )
}

function Detail({ label, value }: { label: string; value: string | null | undefined }) {
  const c = useColors()
  if (!value) return null
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Text variant="small" color={c.muted}>
        {label}
      </Text>
      <Text variant="body" style={{ flex: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </Row>
  )
}

interface DetailProps {
  task: Task | null
  users: User[]
  onClose: () => void
  onComplete: (task: Task, date?: string) => void
  onSnooze: (task: Task, duration: SnoozeDuration) => void
  onEdit: (task: Task) => void
}

export function ChoreDetailSheet({ task, users, onClose, onComplete, onSnooze, onEdit }: DetailProps) {
  const c = useColors()
  const hid = task?.householdId ?? 0
  const remove = useDeleteTask(hid)
  const [other, setOther] = useState('')
  if (!task) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>

  const today = todayIso()
  const assignee = users.find((u) => u.id === task.assignedTo)
  const done = (date?: string) => {
    onComplete(task, date)
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={task.name}
      footer={
        <>
          <Button label="Done today" icon="checkmark" onPress={() => done()} testID="complete-today" />
          <Row>
            <Button label="Edit" kind="secondary" icon="create-outline" style={{ flex: 1 }} onPress={() => onEdit(task)} />
            <Button
              label="Delete"
              kind="ghost"
              icon="trash-outline"
              style={{ flex: 1 }}
              onPress={async () => {
                if (await confirm(`Delete "${task.name}"?`, 'This also deletes its history.', 'Delete')) {
                  remove.mutate(task.id)
                  onClose()
                }
              }}
            />
          </Row>
        </>
      }>
      <View style={{ gap: space.sm }}>
        <Detail label="Area" value={task.area} />
        <Detail label="How often" value={task.frequency} />
        <Detail label="Next due" value={task.nextDue ? `${shortDate(task.nextDue)} (${relativeDay(task.nextDue, today)})` : 'When needed'} />
        <Detail label="Last done" value={task.lastCompleted ? shortDate(task.lastCompleted) : 'Never'} />
        <Detail label="Day" value={task.assignedDay} />
        <Detail label="Season" value={task.season} />
        {assignee && (
          <Row style={{ justifyContent: 'space-between' }}>
            <Text variant="small" color={c.muted}>
              Assigned to
            </Text>
            <Row>
              <Avatar name={assignee.name} color={assignee.color} size={22} />
              <Text>{assignee.name}</Text>
            </Row>
          </Row>
        )}
      </View>
      {task.notes ? <Text>{task.notes}</Text> : null}
      {task.extendedNotes ? (
        <View style={{ gap: space.xs }}>
          <Text variant="label" color={c.muted}>
            NOTES
          </Text>
          <Text>{task.extendedNotes}</Text>
        </View>
      ) : null}
      <Divider />
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          DONE ON A DIFFERENT DAY
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="Yesterday" onPress={() => done(addDays(today, -1))} />
          <Chip label="2 days ago" onPress={() => done(addDays(today, -2))} />
          <Chip label="3 days ago" onPress={() => done(addDays(today, -3))} />
        </Row>
        <Row>
          <View style={{ flex: 1 }}>
            <Field placeholder="yyyy-mm-dd" value={other} onChangeText={setOther} autoCapitalize="none" accessibilityLabel="Date done" />
          </View>
          <Button label="Save" kind="secondary" disabled={!isDate(other) || other > today} onPress={() => done(other)} />
        </Row>
      </View>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          SNOOZE
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {SNOOZES.map((s) => (
            <Chip
              key={s.value}
              label={s.label}
              icon="alarm-outline"
              onPress={() => {
                onSnooze(task, s.value)
                onClose()
              }}
            />
          ))}
        </Row>
      </View>
    </Sheet>
  )
}

const empty: TaskInput = { name: '', area: '', frequency: '', assignedDay: null, season: null, notes: null, extendedNotes: null, assignedTo: null, nextDue: null }

export function ChoreFormSheet({ open, task, householdId, users, onClose }: { open: boolean; task: Task | null; householdId: number; users: User[]; onClose: () => void }) {
  const c = useColors()
  const save = useSaveTask(householdId)
  const today = todayIso()
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<TaskInput>(() =>
      task
        ? {
            name: task.name,
            area: task.area,
            frequency: task.frequency,
            assignedDay: task.assignedDay || null,
            season: task.season || null,
            notes: task.notes || null,
            extendedNotes: task.extendedNotes || null,
            assignedTo: task.assignedTo,
            nextDue: task.nextDue || null,
          }
        : { ...empty, nextDue: today },
  )

  const set = <K extends keyof TaskInput>(key: K, value: TaskInput[K]) => setForm((f) => ({ ...f, [key]: value }))
  const areas = Array.from(new Set<string>([...TASK_AREAS, ...(form.area ? [form.area] : [])]))
  const frequencies = Array.from(new Set<string>([...TASK_FREQUENCIES, 'Fortnightly', 'Twice-weekly', ...(form.frequency ? [form.frequency] : [])]))

  const submit = () => {
    if (!form.name.trim() || !form.area || !form.frequency) {
      setError('Type a name, then choose an area and how often.')
      return
    }
    if (form.nextDue && !isDate(form.nextDue)) {
      setError('Type the due date as yyyy-mm-dd.')
      return
    }
    save.mutate({ id: task?.id, input: { ...form, name: form.name.trim() } }, { onSuccess: onClose, onError: (e) => setError(e.message) })
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task ? 'Edit chore' : 'New chore'}
      footer={<Button label={task ? 'Save' : 'Add chore'} onPress={submit} busy={save.isPending} testID="save-chore" />}>
      <Field label="Name" value={form.name} onChangeText={(v) => set('name', v)} placeholder="Clean the shower" autoFocus={!task} testID="chore-name" />
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.textSoft}>
          Area
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {areas.map((a) => (
            <Chip key={a} label={a} selected={form.area === a} onPress={() => set('area', a)} />
          ))}
        </Row>
      </View>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.textSoft}>
          How often
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          {frequencies.map((f) => (
            <Chip key={f} label={f} selected={form.frequency === f} onPress={() => set('frequency', f)} />
          ))}
        </Row>
      </View>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.textSoft}>
          Next due
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="Today" selected={form.nextDue === today} onPress={() => set('nextDue', today)} />
          <Chip label="Tomorrow" selected={form.nextDue === addDays(today, 1)} onPress={() => set('nextDue', addDays(today, 1))} />
          <Chip label="Next week" selected={form.nextDue === addDays(today, 7)} onPress={() => set('nextDue', addDays(today, 7))} />
          <Chip label="When needed" selected={!form.nextDue} onPress={() => set('nextDue', null)} />
        </Row>
        <Field placeholder="yyyy-mm-dd" value={form.nextDue ?? ''} onChangeText={(v) => set('nextDue', v || null)} autoCapitalize="none" accessibilityLabel="Next due date" />
      </View>
      {users.length > 0 && (
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.textSoft}>
            Assigned to
          </Text>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label="Anyone" selected={!form.assignedTo} onPress={() => set('assignedTo', null)} />
            {users.map((u) => (
              <Chip key={u.id} label={u.name} color={u.color} selected={form.assignedTo === u.id} onPress={() => set('assignedTo', u.id)} />
            ))}
          </Row>
        </View>
      )}
      <Field label="Short note" value={form.notes ?? ''} onChangeText={(v) => set('notes', v || null)} placeholder="Use the spray under the sink" />
      <Field label="Instructions" value={form.extendedNotes ?? ''} onChangeText={(v) => set('extendedNotes', v || null)} multiline />
      <Row>
        <View style={{ flex: 1 }}>
          <Field label="Day" value={form.assignedDay ?? ''} onChangeText={(v) => set('assignedDay', v || null)} placeholder="Monday" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="Season" value={form.season ?? ''} onChangeText={(v) => set('season', v || null)} placeholder="All" />
        </View>
      </Row>
      {error && (
        <Muted role="alert" style={{ color: c.error }}>
          {error}
        </Muted>
      )}
    </Sheet>
  )
}
