// The web app cannot schedule a notification for later, so reminders are
// only for the iOS and Android apps. The calendar feed works everywhere.
import type { PlannedNotification } from './plan'

export const remindersSupported = false

export type PermissionState = 'granted' | 'denied' | 'undetermined'

export const permissionState = async (): Promise<PermissionState> => 'denied'
export const requestPermission = async (): Promise<boolean> => false
export const applyPlan = async (_plan: PlannedNotification[]): Promise<void> => {}
export const clearScheduled = async (): Promise<void> => {}
export const sendTestReminder = async (): Promise<void> => {}
export const onReminderOpened = (_onOpen: (url: string) => void): (() => void) => () => {}
