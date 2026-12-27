import { useState } from 'react'
import { View } from 'react-native'
import { PROJECT_STATUSES, useCreateProject, useProjects, useUpdateProject, type ProjectDetail, type ProjectHeaderEdit } from '@/api/projects'
import { validDate } from '@/components/appliances/warranty'
import { parseAmount } from '@/components/quotes/money'
import { Button, Chip, Field, Muted, Row, Sheet } from '@/components/ui'
import { addDays, todayIso } from '@/lib/dates'
import { haptics } from '@/lib/haptics'
import { STATUS_LABELS } from '@/lib/projects'
import { isOpen, projectsBefore } from '@/lib/schedule'
import { space, useColors } from '@/lib/theme'

/** A new project: a title and an idea. Claude fills in the plan. */
export function NewProjectSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (id: number) => void }) {
  const c = useColors()
  const create = useCreateProject()
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const save = () =>
    title.trim() &&
    create.mutate(
      { title: title.trim(), summary: summary.trim() || null },
      {
        onSuccess: (r) => {
          haptics.success()
          onClose()
          onSaved(r.id)
        },
      },
    )
  return (
    <Sheet open={open} onClose={onClose} title="New project" footer={<Button label="Create" onPress={save} disabled={!title.trim()} busy={create.isPending} testID="project-create" />}>
      <Field label="Title" value={title} onChangeText={setTitle} placeholder="For example Lay a patio" testID="project-title" autoFocus />
      <Field label="The idea" value={summary} onChangeText={setSummary} placeholder="What you want, in a few words" multiline style={{ minHeight: 96, textAlignVertical: 'top' }} />
      <Muted>To make the full plan, ask Claude to plan this project with the Tuis MCP server.</Muted>
      {create.error && <Muted style={{ color: c.error }}>{create.error.message}</Muted>}
    </Sheet>
  )
}

/** Change the title, the status, the budget, the date or the notes. Only the changed fields go to the server. */
export function EditProjectSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: ProjectDetail }) {
  const c = useColors()
  const update = useUpdateProject(project.id)
  const [title, setTitle] = useState(project.title)
  const [status, setStatus] = useState(project.status)
  const [budget, setBudget] = useState(project.budget === null ? '' : String(project.budget))
  const [target, setTarget] = useState(project.targetDate ?? '')
  const [summary, setSummary] = useState(project.summary ?? '')
  const [notes, setNotes] = useState(project.notes ?? '')
  const [startDate, setStartDate] = useState(project.startDate ?? '')
  const [days, setDays] = useState(project.durationDays === null ? '' : String(project.durationDays))
  const [dependsOn, setDependsOn] = useState(project.dependsOn)
  const projects = useProjects()
  // Leave out the projects that already wait for this one. Keep a chosen project in the list when it is finished.
  const others = (projects.data ?? []).filter((p) => p.id !== project.id && (isOpen(p.status) || project.dependsOn.includes(p.id)) && !projectsBefore(p.id, projects.data ?? []).has(project.id))
  const toggle = (id: number) => setDependsOn((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]))
  const [error, setError] = useState<string | null>(null)
  const today = todayIso()

  const save = () => {
    const body: ProjectHeaderEdit = {}
    if (!title.trim()) return setError('Type a title.')
    if (title.trim() !== project.title) body.title = title.trim()
    if (status !== project.status) body.status = status
    const amount = budget.trim() ? parseAmount(budget) : null
    if (budget.trim() && amount === null) return setError('Type the budget as a number.')
    if (amount !== project.budget) body.budget = amount
    if (target && !validDate(target)) return setError('Type the date as YYYY-MM-DD.')
    if ((target || null) !== project.targetDate) body.targetDate = target || null
    if (startDate && !validDate(startDate)) return setError('Type the date as YYYY-MM-DD.')
    if ((startDate || null) !== project.startDate) body.startDate = startDate || null
    const duration = days.trim() ? Number(days) : null
    if (duration !== null && (!Number.isInteger(duration) || duration < 1)) return setError('Type the days as a whole number.')
    if (duration !== project.durationDays) body.durationDays = duration
    if ([...dependsOn].sort().join() !== [...project.dependsOn].sort().join()) body.dependsOn = dependsOn
    if ((summary.trim() || null) !== project.summary) body.summary = summary.trim() || null
    if ((notes.trim() || null) !== project.notes) body.notes = notes.trim() || null
    if (Object.keys(body).length === 0) return onClose()
    update.mutate(body, {
      onSuccess: () => {
        haptics.success()
        onClose()
      },
    })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Change the project" footer={<Button label="Save" onPress={save} busy={update.isPending} testID="project-save" />}>
      <Field label="Title" value={title} onChangeText={setTitle} />
      <View style={{ gap: space.xs }}>
        <Muted>Status</Muted>
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {PROJECT_STATUSES.map((s) => (
            <Chip key={s} label={STATUS_LABELS[s]} selected={status === s} onPress={() => setStatus(s)} />
          ))}
        </Row>
      </View>
      <Field label="Budget" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" placeholder="$" testID="project-budget" />
      <View style={{ gap: space.xs }}>
        <Field label="Finish by" value={target} onChangeText={setTarget} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} />
        <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
          {(
            [
              ['2 weeks', addDays(today, 14)],
              ['1 month', addDays(today, 30)],
              ['3 months', addDays(today, 91)],
            ] as const
          ).map(([label, date]) => (
            <Chip key={label} label={label} selected={target === date} onPress={() => setTarget(date)} />
          ))}
          {target ? <Chip label="Clear" onPress={() => setTarget('')} /> : null}
        </Row>
      </View>
      {others.length > 0 && (
        <View style={{ gap: space.xs }}>
          <Muted>Do these projects first</Muted>
          <Row gap={space.xs} style={{ flexWrap: 'wrap' }}>
            {others.map((p) => (
              <Chip key={p.id} label={p.title} icon={dependsOn.includes(p.id) ? 'checkmark' : undefined} selected={dependsOn.includes(p.id)} onPress={() => toggle(p.id)} />
            ))}
          </Row>
        </View>
      )}
      <Field label="Don’t start before" value={startDate} onChangeText={setStartDate} placeholder="YYYY-MM-DD" autoCapitalize="none" maxLength={10} testID="project-start" />
      <Field
        label="Days from start to finish"
        value={days}
        onChangeText={setDays}
        keyboardType="number-pad"
        placeholder={project.estimatedDays !== null ? `${project.estimatedDays}, from the steps` : '1'}
        testID="project-days"
      />
      <Field label="Summary" value={summary} onChangeText={setSummary} multiline style={{ minHeight: 120, textAlignVertical: 'top' }} />
      <Field label="Your notes" value={notes} onChangeText={setNotes} multiline style={{ minHeight: 80, textAlignVertical: 'top' }} />
      <Muted>Claude keeps the fields that you change when it updates the plan.</Muted>
      {(error || update.error) && <Muted style={{ color: c.error }}>{error ?? update.error?.message}</Muted>}
    </Sheet>
  )
}
