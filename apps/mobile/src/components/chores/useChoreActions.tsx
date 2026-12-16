import { useCallback, useState } from 'react'
import { useCompleteTask, useSnoozeTask, type CompletionDetails } from '@/api/hooks'
import type { SnoozeDuration, Task, User } from '@/api/types'
import { useIdentity } from '@/lib/identity'
import { ChoreDetailSheet, ChoreFormSheet } from './ChoreSheets'

/** The chore actions and sheets that the home screen and the chores screen share. */
export function useChoreActions(users: User[]) {
  const { household, user } = useIdentity()
  const hid = household?.id ?? 0
  const completeTask = useCompleteTask(hid, user?.id)
  const snoozeTask = useSnoozeTask(hid)
  const [detail, setDetail] = useState<Task | null>(null)
  const [form, setForm] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null })

  const complete = useCallback((task: Task, details?: CompletionDetails) => completeTask.mutate({ task, ...details }), [completeTask])
  const snooze = useCallback((task: Task, duration: SnoozeDuration) => snoozeTask.mutate({ task, duration }), [snoozeTask])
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
        onSnooze={snooze}
        onEdit={(task) => {
          setDetail(null)
          setForm({ open: true, task })
        }}
      />
      <ChoreFormSheet key={form.open ? `form-${form.task?.id ?? 'new'}` : 'closed'} open={form.open} task={form.task} householdId={hid} users={users} onClose={() => setForm({ open: false, task: null })} />
    </>
  )

  const error = completeTask.error ?? snoozeTask.error
  return { complete, snooze, open, create, sheets, error }
}
