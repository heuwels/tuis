import { View } from 'react-native'
import { Card, Muted } from '@/components/ui'
import { setThemePreference, space, useThemePreference, type ThemePreference } from '@/lib/theme'
import { SectionTitle, Segmented } from './shared'

export const THEME_LABELS: Record<ThemePreference, string> = { system: 'System', light: 'Light', dark: 'Dark' }

export function AppearanceSection() {
  const preference = useThemePreference()
  return (
    <View style={{ gap: space.lg }}>
      <SectionTitle title="Appearance" body="Choose light or dark colours for Tuis on this device." />
      <Card>
        <Segmented
          label="Theme"
          value={preference}
          onChange={setThemePreference}
          options={[
            { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
            { value: 'light', label: 'Light', icon: 'sunny-outline' },
            { value: 'dark', label: 'Dark', icon: 'moon-outline' },
          ]}
        />
        <Muted>{preference === 'system' ? 'Tuis uses the setting of this device.' : `Tuis always uses ${THEME_LABELS[preference].toLowerCase()} colours on this device.`}</Muted>
      </Card>
    </View>
  )
}
