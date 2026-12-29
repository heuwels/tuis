import type { IconName } from '@/components/ui'

export const KIND_LABELS: Record<string, string> = { manual: 'Manual', warranty: 'Warranty', receipt: 'Receipt', other: 'Other' }

export const KIND_ICONS: Record<string, IconName> = {
  manual: 'document-text-outline',
  warranty: 'shield-checkmark-outline',
  receipt: 'receipt-outline',
  other: 'attach-outline',
}

/** 2400000 -> "2.3 MB". */
export function sizeText(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = bytes / 1024 / 1024
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}
