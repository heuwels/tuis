import { useSyncExternalStore } from 'react'
import { Appearance, Platform, useColorScheme, useWindowDimensions } from 'react-native'
import { getItem, setItem } from './storage'

// Tuis design tokens. Warm paper neutrals, a eucalyptus green brand colour,
// and terracotta for chores that are late.
const light = {
  bg: '#f7f5f0',
  surface: '#ffffff',
  surface2: '#efece5',
  text: '#1c1a17',
  textSoft: '#3d3a35',
  muted: '#77716a',
  line: '#e4e0d8',
  accent: '#2f5d46',
  accentHover: '#3d7559',
  accentInk: '#ffffff',
  accentSoft: '#e2ede5',
  late: '#b4532a',
  // The two parts of a mortgage payment in a chart. Checked for colour blindness on the surface.
  chartInterest: '#c4572a',
  chartPrincipal: '#2e8a5a',
  lateSoft: '#f8e6dc',
  today: '#a86a12',
  todaySoft: '#f7ecd6',
  done: '#2f7a4f',
  error: '#b42318',
  overlay: '#1c1a1766',
  shadow: '#1c1a17',
}

const dark: typeof light = {
  bg: '#151412',
  surface: '#1f1d1a',
  surface2: '#2a2824',
  text: '#f2efe9',
  textSoft: '#d8d3ca',
  muted: '#9d968b',
  line: '#35322d',
  accent: '#8cc5a3',
  accentHover: '#a9d6bb',
  accentInk: '#10201a',
  accentSoft: '#1f3329',
  late: '#ec9a74',
  chartInterest: '#e2794a',
  chartPrincipal: '#3fae7a',
  lateSoft: '#3a2219',
  today: '#e8b85c',
  todaySoft: '#352812',
  done: '#8cc5a3',
  error: '#f97066',
  overlay: '#000000aa',
  shadow: '#000000',
}

export type Colors = typeof light

// ---------------------------------------------------------------- Theme preference

/** Light, dark, or the setting of the device. Saved on the device as "tuis:theme". */
export type ThemePreference = 'system' | 'light' | 'dark'

const THEME_KEY = 'tuis:theme'
let themePreference: ThemePreference | null = null
const themeListeners = new Set<() => void>()

function readThemePreference(): ThemePreference {
  if (themePreference) return themePreference
  const stored = getItem(THEME_KEY)
  return stored === 'light' || stored === 'dark' ? stored : 'system'
}

// On iOS and Android, the override also changes the native parts: the status
// bar, alerts and the keyboard. The web has no override, so useColors() reads
// the preference itself.
function applyNativeScheme(preference: ThemePreference) {
  if (Platform.OS === 'web') return
  try {
    Appearance.setColorScheme(preference === 'system' ? 'auto' : preference)
  } catch {
    // An old native module. The app colours still follow the preference.
  }
}

/** Apply the saved preference. Call it once, after the storage is ready. */
export function applyStoredThemePreference() {
  applyNativeScheme(readThemePreference())
}

export function setThemePreference(preference: ThemePreference) {
  themePreference = preference
  setItem(THEME_KEY, preference === 'system' ? null : preference)
  applyNativeScheme(preference)
  for (const listener of themeListeners) listener()
}

function subscribeTheme(listener: () => void) {
  themeListeners.add(listener)
  return () => {
    themeListeners.delete(listener)
  }
}

export function useThemePreference(): ThemePreference {
  return useSyncExternalStore(subscribeTheme, readThemePreference, readThemePreference)
}

/** The colour scheme that the app shows now. */
export function useColorMode(): 'light' | 'dark' {
  const system = useColorScheme()
  const preference = useThemePreference()
  if (preference !== 'system') return preference
  return system === 'dark' ? 'dark' : 'light'
}

export function useColors(): Colors {
  return useColorMode() === 'dark' ? dark : light
}

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const
export const type = {
  title: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  heading: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  label: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, letterSpacing: 0.3 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
} as const

// Each household member has a colour name. These are the swatches.
/** The colour of a person. The server stores a hex value. Older data can have a colour name. */
export function personColor(color: string | null | undefined, fallback = '#77716a'): string {
  if (!color) return fallback
  if (color.startsWith('#')) return color
  return memberColors[color] ?? fallback
}

export const memberColors: Record<string, string> = {
  blue: '#3b82f6',
  red: '#ef4444',
  green: '#22c55e',
  amber: '#f59e0b',
  violet: '#8b5cf6',
  pink: '#ec4899',
  cyan: '#06b6d4',
  orange: '#f97316',
}

// Layout classes. See "Layout across devices" in docs/plans/expo-app.md.
export type LayoutClass = 'compact' | 'medium' | 'expanded'
export const BREAKPOINT_MEDIUM = 600
export const BREAKPOINT_EXPANDED = 1024
export const MAX_WIDTH = 720

export function layoutClassFor(width: number): LayoutClass {
  if (width >= BREAKPOINT_EXPANDED) return 'expanded'
  if (width >= BREAKPOINT_MEDIUM) return 'medium'
  return 'compact'
}

export function useLayoutClass(): LayoutClass {
  return layoutClassFor(useWindowDimensions().width)
}

export const isWeb = Platform.OS === 'web'
