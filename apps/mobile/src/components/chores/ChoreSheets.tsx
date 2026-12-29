import { type Href, useRouter } from 'expo-router'
import { useState } from 'react'
import { Alert, Platform, Pressable, View } from 'react-native'
import { useDeleteTask, useSaveTask, type CompletionDetails, type TaskInput } from '@/api/hooks'
import { useAppliances, useVendors } from '@/api/house'
import type { SnoozeDuration, Task, User } from '@/api/types'
import { TASK_AREAS, TASK_FREQUENCIES } from '@/api/types'
import { addDays, relativeDay, shortDate, todayIso } from '@/lib/dates'
import { space, useColors } from '@/lib/theme'
import { Avatar, Button, Chip, Divider, Field, Loading, Muted, Row, Sheet, Text } from '../ui'
import { SNOOZES } from './ChoreRow'
import { OptionPicker } from './OptionPicker'
import { completionDateProblem } from './options'
import { KEEP_MAIN } from '@/lib/nav'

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
  onComplete: (task: Task, details?: CompletionDetails) => void
  onUndo: (task: Task) => void
  /** The current user. The details form uses this person as the default. */
  userId?: number
  onSnooze: (task: Task, duration: SnoozeDuration) => void
  onEdit: (task: Task) => void
}

/** Record a completion with a date, a person, a vendor and a cost. */
function CompletionDetailsForm({ users, userId, onDone, onBack }: { users: User[]; userId?: number; onDone: (details: CompletionDetails) => void; onBack: () => void }) {
  const c = useColors()
  const vendors = useVendors()
  const today = todayIso()
  const [date, setDate] = useState(today)
  const [by, setBy] = useState<number | null>(userId ?? null)
  const [vendorId, setVendorId] = useState<number | null>(null)
  const [cost, setCost] = useState('')
  const [error, setError] = useState<string | null>(null)

  const submit = () => {
    const problem = completionDateProblem(date, today)
    if (problem) {
      setError(problem)
      return
    }
    onDone({ date: date.trim(), completedBy: by, vendorId, cost: cost.trim() })
  }

  return (
    <>
      <Muted>Record who did the chore. Add a vendor and a cost if necessary.</Muted>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.textSoft}>
          Date done
        </Text>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="Today" selected={date === today} onPress={() => setDate(today)} />
          <Chip label="Yesterday" selected={date === addDays(today, -1)} onPress={() => setDate(addDays(today, -1))} />
          <Chip label="2 days ago" selected={date === addDays(today, -2)} onPress={() => setDate(addDays(today, -2))} />
        </Row>
        <Field placeholder="yyyy-mm-dd" value={date} onChangeText={setDate} autoCapitalize="none" accessibilityLabel="Date done" testID="completion-date" />
      </View>
      {users.length > 0 && (
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.textSoft}>
            Done by
          </Text>
          <Row style={{ flexWrap: 'wrap' }}>
            {users.map((u) => (
              <Chip key={u.id} label={u.name} color={u.color} selected={by === u.id} onPress={() => setBy(u.id)} />
            ))}
            <Chip label="Nobody" selected={by === null} onPress={() => setBy(null)} />
          </Row>
        </View>
      )}
      {vendors.isPending ? (
        <Loading />
      ) : vendors.isError ? (
        <Muted style={{ color: c.error }}>Tuis cannot load the vendors.</Muted>
      ) : (
        <OptionPicker
          label="Vendor (optional)"
          options={vendors.data.map((v) => ({ id: v.id, label: v.name, hint: v.category }))}
          value={vendorId}
          onChange={setVendorId}
          filterLabel="Find a vendor"
        />
      )}
      <Field label="Cost (optional)" value={cost} onChangeText={setCost} placeholder="150.00" keyboardType="decimal-pad" testID="completion-cost" />
      {error && (
        <Muted role="alert" style={{ color: c.error }}>
          {error}
        </Muted>
      )}
      <Row>
        <Button label="Back" kind="secondary" icon="arrow-back" style={{ flex: 1 }} onPress={onBack} />
        <Button label="Save" icon="checkmark" style={{ flex: 1 }} onPress={submit} testID="complete-with-details-save" />
      </Row>
    </>
  )
}

function ApplianceLink({ id, onOpen }: { id: number; onOpen: (id: number) => void }) {
  const c = useColors()
  const appliances = useAppliances()
  const appliance = appliances.data?.find((a) => a.id === id)
  const name = appliance ? appliance.name + (appliance.location ? ` (${appliance.location})` : '') : appliances.isPending ? 'Loading' : 'Unknown appliance'
  return (
    <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
      <Text variant="small" color={c.muted}>
        Appliance
      </Text>
      <Pressable onPress={() => onOpen(id)} accessibilityRole="link" accessibilityLabel={`Open the appliance ${name}`} testID="chore-appliance" style={{ flex: 1 }}>
        <Text variant="bodyStrong" color={c.accent} style={{ textAlign: 'right' }}>
          {name}
        </Text>
      </Pressable>
    </Row>
  )
}

export function ChoreDetailSheet({ task, users, userId, onClose, onComplete, onUndo, onSnooze, onEdit }: DetailProps) {
  const c = useColors()
  const router = useRouter()
  const hid = task?.householdId ?? 0
  const remove = useDeleteTask(hid)
  const [other, setOther] = useState('')
  const [withDetails, setWithDetails] = useState(false)
  if (!task) return <Sheet open={false} onClose={onClose} title="">{null}</Sheet>

  const today = todayIso()
  const assignee = users.find((u) => u.id === task.assignedTo)
  const done = (date?: string) => {
    onComplete(task, date ? { date } : undefined)
    onClose()
  }

  if (withDetails) {
    // The same Sheet element, so that the modal stays open when the content changes.
    return (
      <Sheet open onClose={onClose} title={task.name}>
        <CompletionDetailsForm
          users={users}
          userId={userId}
          onBack={() => setWithDetails(false)}
          onDone={(details) => {
            onComplete(task, details)
            onClose()
          }}
        />
      </Sheet>
    )
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={task.name}
      footer={
        <>
          {task.lastCompleted === today ? (
            <Button
              label="Mark as not done"
              icon="arrow-undo-outline"
              onPress={() => {
                onClose()
                onUndo(task)
              }}
              testID="undo-complete"
            />
          ) : (
            <Button label="Done today" icon="checkmark" onPress={() => done()} testID="complete-today" />
          )}
          <Button label="Done, with details" kind="secondary" icon="list-outline" onPress={() => setWithDetails(true)} testID="complete-with-details" />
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
        {task.applianceId ? (
          <ApplianceLink
            id={task.applianceId}
            onOpen={(id) => {
              onClose()
              router.push(`/appliances/${id}` as Href, KEEP_MAIN)
            }}
          />
        ) : null}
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

const empty: TaskInput = { name: '', area: '', frequency: '', assignedDay: null, season: null, notes: null, extendedNotes: null, assignedTo: null, applianceId: null, nextDue: null }

export function ChoreFormSheet({ open, task, householdId, users, onClose }: { open: boolean; task: Task | null; householdId: number; users: User[]; onClose: () => void }) {
  const c = useColors()
  const save = useSaveTask(householdId)
  const appliances = useAppliances()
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
            applianceId: task.applianceId ?? null,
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
      {appliances.data && (appliances.data.length > 0 || form.applianceId) ? (
        <OptionPicker
          label="Appliance"
          options={appliances.data.map((a) => ({ id: a.id, label: a.name, hint: a.location }))}
          value={form.applianceId}
          onChange={(v) => set('applianceId', v)}
          filterLabel="Find an appliance"
        />
      ) : null}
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
