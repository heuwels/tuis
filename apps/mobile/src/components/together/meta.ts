import { Platform, Share } from 'react-native'
import type { IconName } from '@/components/ui'
import { memberColors } from '@/lib/theme'

// Icons and colours for the categories. The colours are the member swatches,
// which read well on the light and the dark theme.
export const CATEGORY_ICONS: Record<string, IconName> = {
  location: 'location-outline',
  activity: 'sparkles-outline',
  restaurant: 'restaurant-outline',
  dish: 'pizza-outline',
  film: 'film-outline',
}

export const CATEGORY_COLORS: Record<string, string> = {
  location: memberColors.blue,
  activity: memberColors.violet,
  restaurant: memberColors.amber,
  dish: memberColors.green,
  film: memberColors.pink,
}

export const categoryIcon = (category: string): IconName => CATEGORY_ICONS[category] ?? 'heart-outline'
export const categoryColor = (category: string, fallback: string) => CATEGORY_COLORS[category] ?? fallback

/** A light tint of a #rrggbb colour, for icon backgrounds. */
export const tint = (hex: string) => (/^#[0-9a-f]{6}$/i.test(hex) ? `${hex}26` : hex)

export const imageUri = (url: string | null | undefined) => (url && /^https?:\/\//i.test(url) ? url : null)

/**
 * Give an export to the person. On the web the browser downloads a file. On a
 * phone the share sheet opens, where the person can copy, save or send the text.
 */
export async function deliverText(text: string, filename: string, mime: string): Promise<'downloaded' | 'shared' | 'dismissed'> {
  if (Platform.OS === 'web') {
    const blob = new Blob([text], { type: mime })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return 'downloaded'
  }
  const result = await Share.share({ message: text, title: filename })
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared'
}
