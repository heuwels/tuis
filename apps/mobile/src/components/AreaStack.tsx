import { Stack } from 'expo-router'
import type { ReactNode } from 'react'
import { fonts, useColors } from '@/lib/theme'

/**
 * The stack of an area that has its own screens, for example a list and a
 * detail screen. Put it in the _layout.tsx of the area folder. The index
 * screen has the title of the area.
 */
export function AreaStack({ title, children }: { title: string; children?: ReactNode }) {
  const c = useColors()
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.accent,
        headerTitleStyle: { fontFamily: fonts.semibold, color: c.text },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: c.bg },
      }}>
      <Stack.Screen name="index" options={{ title, headerLargeTitle: true }} />
      {children}
    </Stack>
  )
}
