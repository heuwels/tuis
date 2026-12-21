import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular'
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium'
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold'
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold'
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { shouldRetry } from '@/api/http'
import { QuickActions } from '@/components/refuel/QuickActions'
import { ConnectionProvider } from '@/lib/connection'
// Defines the background task of the reminders. It must load at the start.
import '@/lib/reminders/background'
import { storageReady } from '@/lib/storage'
import { applyStoredThemePreference, fonts, useColorMode, useColors } from '@/lib/theme'

SplashScreen.preventAutoHideAsync().catch(() => {})

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: shouldRetry,
    },
  },
})

// Refetch when the app comes back to the front.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'))
  onlineManager.setOnline(true)
}

export default function RootLayout() {
  const c = useColors()
  const mode = useColorMode()
  const [loaded, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold })
  const [stored, setStored] = useState(false)
  useEffect(() => {
    void storageReady().then(() => {
      applyStoredThemePreference()
      setStored(true)
    })
  }, [])
  // On the web, form controls and scroll bars follow the chosen scheme too.
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.documentElement.style.colorScheme = mode
  }, [mode])
  const ready = (loaded || failed) && stored
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {})
  }, [ready])
  if (!ready) return null

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: c.bg }}>
      <QueryClientProvider client={queryClient}>
        <ConnectionProvider>
          <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: c.bg },
              headerTintColor: c.accent,
              headerTitleStyle: { fontFamily: fonts.semibold, color: c.text },
              headerShadowVisible: false,
              headerBackButtonDisplayMode: 'minimal',
              contentStyle: { backgroundColor: c.bg },
            }}>
            <Stack.Screen name="(app)" options={{ headerShown: false }} />
            <Stack.Screen name="connect" options={{ headerShown: false }} />
            <Stack.Screen name="scan" options={{ title: 'Scan the code', presentation: 'modal' }} />
            <Stack.Screen name="pair" options={{ title: 'Pair this device' }} />
            <Stack.Screen name="cook/[id]" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
            <Stack.Screen name="refuel" options={{ headerShown: false }} />
          </Stack>
          <QuickActions />
        </ConnectionProvider>
      </QueryClientProvider>
    </GestureHandlerRootView>
  )
}
