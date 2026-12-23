import { useCallback, useState } from 'react'
import { useCompleteTask, useSnoozeTask, useUndoCompletion, useUndoSnooze, type CompletionDetails } from '@/api/hooks'
import type { SnoozeDuration, Task, User } from '@/api/types'
import { useIdentity } from '@/lib/identity'
import { showToast } from '@/lib/toast'
import { SNOOZES } from './ChoreRow'
import { ChoreDetailSheet, ChoreFormSheet, confirm } from './ChoreSheets'

/** The chore actions and sheets that the home screen and the chores screen share. */
export function useChoreActions(users: User[]) {
  const { household, user } = useIdentity()
  const hid = household?.id ?? 0
  const completeTask = useCompleteTask(hid, user?.id)
  const snoozeTask = useSnoozeTask(hid)
  const undoTask = useUndoCompletion(hid)
  const undoSnooze = useUndoSnooze(hid)
  const [detail, setDetail] = useState<Task | null>(null)
  const [form, setForm] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null })

  // The toast waits for the server. An undo of a completion that failed would take back an older one.
  // The error of a failed action shows on the screen, so the catch has nothing to do.
  const complete = useCallback(
    (task: Task, details?: CompletionDetails) => {
      completeTask
        .mutateAsync({ task, ...details })
        .then(() => showToast(`Marked “${task.name}” as done`, { label: 'Undo', run: () => undoTask.mutate(task) }))
        .catch(() => {})
    },
    [completeTask, undoTask],
  )
  // The question stops a fast second tap from taking back the first one.
  const undo = useCallback(
    async (task: Task) => {
      if (await confirm(`Mark "${task.name}" as not done?`, 'This removes it from the history and puts the old due date back.', 'Not done')) undoTask.mutate(task)
    },
    [undoTask],
  )
  const snooze = useCallback(
    (task: Task, duration: SnoozeDuration) => {
      const time = SNOOZES.find((s) => s.value === duration)?.label
      snoozeTask
        .mutateAsync({ task, duration })
        .then(() => showToast(`Snoozed “${task.name}” for ${time}`, { label: 'Undo', run: () => undoSnooze.mutate(task) }))
        .catch(() => {})
    },
    [snoozeTask, undoSnooze],
  )
  const open = useCallback((task: Task) => setDetail(task), [])
  const create = useCallback(() => setForm({ open: true, task: null }), [])

  const sheets = (
    <>
      <ChoreDetailSheet
        key={detail?.id ?? 'none'}
        task={detail}
        users={users}
        userId={user?.id}
        onClose={() => setDetail(null)}
        onComplete={complete}
        onUndo={undo}
        onSnooze={snooze}
        onEdit={(task) => {
          setDetail(null)
          setForm({ open: true, task })
        }}
      />
      <ChoreFormSheet key={form.open ? `form-${form.task?.id ?? 'new'}` : 'closed'} open={form.open} task={form.task} householdId={hid} users={users} onClose={() => setForm({ open: false, task: null })} />
    </>
  )

  const error = completeTask.error ?? undoTask.error ?? snoozeTask.error ?? undoSnooze.error
  return { complete, undo, snooze, open, create, sheets, error }
}
